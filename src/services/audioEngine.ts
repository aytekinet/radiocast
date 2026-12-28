import {
  RadioStation,
  PodcastEpisode,
  PlayableItem,
  Audiobook,
  AudiobookTrack,
  ReconnectState,
  SleepTimerState,
  StreamCandidate,
} from '../types';
import { registerStationClick } from './radioApi';
import {
  getPodcastProgressEntry,
  savePodcastProgress,
  addRecentlyPlayed,
} from './storage';
import { getOfflineAudioUrl } from './offlineStorage';
import {
  getSmartCandidatesForStation,
  saveWorkingStream,
  invalidateWorkingStream,
  isRealAudioProgressing,
  fetchOnDemandRadioBrowserAlternatives,
  detectStreamTransport,
  computeReconnectDelayMs,
  RECONNECT_BASE_DELAYS_SEC,
} from './smartStreamSelector';
import Hls from 'hls.js';

export type PlaybackStatus =
  | 'idle'
  | 'connecting'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'ended'
  | 'error';

export interface AudioEngineCallbacks {
  onStatusChange?: (status: PlaybackStatus) => void;
  onError?: (errorMsg: string) => void;
  onItemChange?: (item: PlayableItem | null) => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onPlaybackRateChange?: (rate: number) => void;
  onEnded?: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  onReconnectChange?: (state: ReconnectState) => void;
  onSleepTimerTick?: (state: SleepTimerState) => void;
  onAutoplayBlockedChange?: (blocked: boolean) => void;
}

export interface AudioEngineDebugInfo {
  status: PlaybackStatus;
  mode: string | null;
  currentTitle: string;
  currentUrl: string;
  currentTransport: string;
  candidateIndex: number;
  totalCandidates: number;
  candidates: string[];
  watchdogRemainingSec: number;
  volume: number;
  muted: boolean;
  readyState: number;
  networkState: number;
  hlsActive: boolean;
  errorCode: number | null;
  errorMessage: string | null;
  startupDurationMs: number | null;
  sessionId: number;
  attemptId: number;
  reconnectAttempt: number;
  isReconnecting: boolean;
  waitingForOnline: boolean;
  autoplayBlocked: boolean;
  sleepTimerRemainingSec: number;
}

class AudioEngine {
  private audio: HTMLAudioElement;
  private currentItem: PlayableItem | null = null;
  private status: PlaybackStatus = 'idle';
  private callbacks: AudioEngineCallbacks = {};

  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogStartTime = 0;
  private readonly startupWatchdogMs = 5500;
  private readonly stallWatchdogMs = 7000;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private stallAnchorTime = -1;
  private stablePlaybackResetTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly stablePlaybackResetMs = 20000;
  private lastProgressWallClock = 0;

  private progressSaveTimer: ReturnType<typeof setInterval> | null = null;

  private candidates: StreamCandidate[] = [];
  private candidateIndex = 0;
  private playbackRate = 1.0;
  private podcastPlaybackRate = 1.0;
  private hlsInstance: Hls | null = null;
  private clickTimestamp = 0;
  private startupDurationMs: number | null = null;
  private hasTriedOnDemandAlternatives = false;

  private currentSessionId = 0;
  private activeMediaSessionId = 0;
  private currentAttemptId = 0;
  private intentionalStop = false;
  private desiredPlayback = false;
  private autoplayBlocked = false;

  private timeUpdateListeners = new Set<(curr: number, dur: number) => void>();
  private statusListeners = new Set<(status: PlaybackStatus) => void>();
  private itemListeners = new Set<(item: PlayableItem | null) => void>();
  private lastPositionUpdate = 0;

  // 5-stage exponential reconnect with jitter for live radio (1, 2, 4, 8, 15s)
  private reconnectAttempt = 0;
  private readonly maxReconnectAttempts = RECONNECT_BASE_DELAYS_SEC.length;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectNextInSec = 0;
  private reconnectScheduledAt = 0;
  private reconnectDelayMs = 0;
  private isReconnecting = false;
  private waitingForOnline = false;
  private exhaustedReconnect = false;

  // Sleep timer with 30s gradual fade-out
  private sleepTimerInterval: ReturnType<typeof setInterval> | null = null;
  private sleepTimerEndAt = 0;
  private sleepTimerTotalDurationMinutes = 0;
  private originalVolumeBeforeFade = 0.8;
  private isFadingOut = false;

  public subscribeTimeUpdate(listener: (curr: number, dur: number) => void): () => void {
    this.timeUpdateListeners.add(listener);
    return () => {
      this.timeUpdateListeners.delete(listener);
    };
  }

  public getTimeUpdateListenerCount(): number {
    return this.timeUpdateListeners.size;
  }

  public subscribeStatus(listener: (status: PlaybackStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public subscribeItem(listener: (item: PlayableItem | null) => void): () => void {
    this.itemListeners.add(listener);
    listener(this.currentItem);
    return () => {
      this.itemListeners.delete(listener);
    };
  }

  constructor() {
    if (typeof Audio !== 'undefined') {
      this.audio = new Audio();
      this.audio.preload = 'none';

      let savedVol = 0.8;
      try {
        const raw = localStorage.getItem('player-volume');
        if (raw) {
          const parsed = parseFloat(raw);
          if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
            savedVol = parsed;
          }
        }
      } catch {
        // ignore
      }

      this.audio.volume = savedVol;
      this.originalVolumeBeforeFade = savedVol;
      this.audio.muted = false;

      this.setupAudioListeners();
      this.setupPermanentMediaSessionHandlers();
      this.setupEnvironmentListeners();
    } else {
      this.audio = {} as HTMLAudioElement;
    }
  }

  private isNavigatorOnline(): boolean {
    if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
      return true;
    }
    return navigator.onLine;
  }

  private setupEnvironmentListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('offline', () => {
      if (this.currentItem?.type !== 'radio' || !this.desiredPlayback || this.intentionalStop) {
        return;
      }
      // Pause reconnect budget while offline instead of wasting attempts
      this.clearReconnectTimers();
      this.clearStallTimer();
      this.waitingForOnline = true;
      this.isReconnecting = true;
      this.reconnectNextInSec = 0;
      this.emitReconnectState();
    });

    window.addEventListener('online', () => {
      if (this.currentItem?.type !== 'radio' || !this.desiredPlayback || this.intentionalStop) {
        return;
      }
      if (this.waitingForOnline || this.isReconnecting || this.status === 'error' || this.status === 'buffering') {
        this.waitingForOnline = false;
        this.exhaustedReconnect = false;
        this.clearReconnectTimers();
        this.clearStallTimer();
        this.candidateIndex = 0;
        this.setStatus('connecting');
        this.emitReconnectState();
        this.startPlaybackCurrentCandidate(this.currentSessionId);
      }
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        if (!this.desiredPlayback || this.intentionalStop || this.currentItem?.type !== 'radio') {
          return;
        }
        const now = Date.now();
        // Check real elapsed wall-clock time if backgrounded during reconnect
        if (this.isReconnecting && !this.waitingForOnline && this.reconnectScheduledAt > 0) {
          if (now - this.reconnectScheduledAt >= this.reconnectDelayMs) {
            this.clearReconnectTimers();
            this.reconnectAttempt++;
            this.candidateIndex = 0;
            this.startPlaybackCurrentCandidate(this.currentSessionId);
          }
          return;
        }
        // Check if live radio silently stalled while tab was backgrounded
        if (
          (this.status === 'buffering' || this.status === 'connecting') &&
          this.lastProgressWallClock > 0 &&
          now - this.lastProgressWallClock > this.stallWatchdogMs
        ) {
          this.tryNextCandidate(this.currentSessionId, this.currentAttemptId);
        }
      });
    }
  }

  private setupPermanentMediaSessionHandlers() {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setActionHandler !== 'function'
    ) {
      return;
    }

    try {
      // Single unified play path routed through state machine (no raw audio.play() bypass)
      navigator.mediaSession.setActionHandler('play', () => {
        this.resume();
      });
    } catch {
      // ignore
    }

    try {
      navigator.mediaSession.setActionHandler('pause', () => {
        this.pause();
      });
    } catch {
      // ignore
    }

    try {
      navigator.mediaSession.setActionHandler('stop', () => {
        this.stop();
      });
    } catch {
      // ignore
    }
  }

  public setCallbacks(callbacks: AudioEngineCallbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks };
    this.updateMediaSessionHandlers();
  }

  private setAutoplayBlocked(blocked: boolean) {
    if (this.autoplayBlocked === blocked) return;
    this.autoplayBlocked = blocked;
    if (this.callbacks.onAutoplayBlockedChange) {
      this.callbacks.onAutoplayBlockedChange(blocked);
    }
  }

  public isAutoplayBlocked(): boolean {
    return this.autoplayBlocked;
  }

  private confirmWorkingStreamSuccess() {
    this.clearWatchdogTimer();
    this.setAutoplayBlocked(false);
    this.waitingForOnline = false;
    this.exhaustedReconnect = false;

    if (this.currentItem?.type === 'radio' && this.currentItem.radio) {
      const stationId = this.currentItem.radio.id || this.currentItem.radio.stationuuid;
      const cand = this.candidates[this.candidateIndex];
      if (stationId && cand) {
        saveWorkingStream(
          stationId,
          cand.url,
          cand.transport,
          cand.audioCodec || this.currentItem.radio.codec
        );
      }
    }
  }

  private scheduleStablePlaybackReset(sessionId: number) {
    this.clearStablePlaybackResetTimer();
    if (this.currentItem?.type !== 'radio') return;
    this.stablePlaybackResetTimer = setTimeout(() => {
      if (
        sessionId === this.currentSessionId &&
        this.status === 'playing' &&
        !this.audio.paused &&
        this.desiredPlayback
      ) {
        this.reconnectAttempt = 0;
        this.isReconnecting = false;
        this.waitingForOnline = false;
        this.exhaustedReconnect = false;
        this.reconnectNextInSec = 0;
        this.emitReconnectState();
      }
    }, this.stablePlaybackResetMs);
  }

  private clearStablePlaybackResetTimer() {
    if (this.stablePlaybackResetTimer) {
      clearTimeout(this.stablePlaybackResetTimer);
      this.stablePlaybackResetTimer = null;
    }
  }

  private startStallWatchdog(sessionId: number, attemptId: number) {
    this.clearStallTimer();
    if (this.currentItem?.type !== 'radio') return;
    this.stallAnchorTime = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
    this.lastProgressWallClock = Date.now();
    this.stallTimer = setTimeout(() => {
      if (
        sessionId !== this.currentSessionId ||
        attemptId !== this.currentAttemptId ||
        !this.desiredPlayback ||
        this.intentionalStop
      ) {
        return;
      }
      const nowTime = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
      const progressed = nowTime > this.stallAnchorTime + 0.15;
      if (!progressed && (this.status === 'buffering' || this.status === 'connecting')) {
        if (!this.isNavigatorOnline()) {
          this.waitingForOnline = true;
          this.isReconnecting = true;
          this.emitReconnectState();
          return;
        }
        this.tryNextCandidate(sessionId, attemptId);
      }
    }, this.stallWatchdogMs);
  }

  private clearStallTimer() {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
  }

  private isEventForCurrentSession(): boolean {
    return this.activeMediaSessionId === this.currentSessionId && !this.intentionalStop;
  }

  private setupAudioListeners() {
    this.audio.addEventListener('loadstart', () => {
      if (!this.isEventForCurrentSession()) return;
      if (this.status !== 'playing' && this.status !== 'paused' && this.status !== 'ended') {
        this.setStatus('connecting');
      }
    });

    const handleActivePlaybackState = () => {
      if (!this.isEventForCurrentSession()) return;
      if (!this.audio.paused && (this.status === 'connecting' || this.status === 'buffering')) {
        this.clearStallTimer();
        this.lastProgressWallClock = Date.now();
        this.confirmWorkingStreamSuccess();
        this.setStatus('playing');
        this.scheduleStablePlaybackReset(this.currentSessionId);
      }
    };

    const syncVerifiedPodcastDuration = () => {
      if (!this.isEventForCurrentSession()) return;
      const finiteDur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? Math.round(this.audio.duration)
          : 0;
      if (this.currentItem?.type === 'podcast' && this.currentItem.podcastEpisode && finiteDur > 0) {
        const ep = this.currentItem.podcastEpisode;
        if (ep.durationSeconds !== finiteDur) {
          this.currentItem = {
            ...this.currentItem,
            podcastEpisode: { ...ep, durationSeconds: finiteDur },
          };
          const existing = getPodcastProgressEntry(ep.id);
          savePodcastProgress(
            ep.id,
            existing?.timeSeconds || 0,
            finiteDur,
            undefined,
            this.currentItem.podcastEpisode,
            { mediaVerifiedDuration: true }
          );
          this.emitItemChange();
        }
        this.timeUpdateListeners.forEach((listener) =>
          listener(this.audio.currentTime || 0, finiteDur)
        );
      }
    };

    this.audio.addEventListener('loadedmetadata', syncVerifiedPodcastDuration);
    this.audio.addEventListener('durationchange', syncVerifiedPodcastDuration);

    this.audio.addEventListener('waiting', () => {
      if (!this.isEventForCurrentSession()) return;
      this.clearStablePlaybackResetTimer();
      if (this.status === 'playing' || this.desiredPlayback) {
        this.setStatus('buffering');
        this.startStallWatchdog(this.currentSessionId, this.currentAttemptId);
      }
    });

    this.audio.addEventListener('stalled', () => {
      if (!this.isEventForCurrentSession()) return;
      this.clearStablePlaybackResetTimer();
      if (this.status === 'playing' || this.desiredPlayback) {
        this.setStatus('buffering');
        this.startStallWatchdog(this.currentSessionId, this.currentAttemptId);
      }
    });

    this.audio.addEventListener('canplay', () => {
      if (!this.isEventForCurrentSession()) return;
      this.clearWatchdogTimer();
      handleActivePlaybackState();
    });

    this.audio.addEventListener('canplaythrough', () => {
      if (!this.isEventForCurrentSession()) return;
      this.clearWatchdogTimer();
      handleActivePlaybackState();
    });

    this.audio.addEventListener('progress', () => {
      if (!this.isEventForCurrentSession()) return;
      handleActivePlaybackState();
    });

    this.audio.addEventListener('playing', () => {
      if (!this.isEventForCurrentSession()) return;
      this.clearWatchdogTimer();
      this.clearStallTimer();
      this.lastProgressWallClock = Date.now();
      this.confirmWorkingStreamSuccess();
      this.setStatus('playing');
      this.scheduleStablePlaybackReset(this.currentSessionId);

      if (this.clickTimestamp > 0) {
        this.startupDurationMs = Date.now() - this.clickTimestamp;
      }

      this.updateMediaSession();
      this.updatePositionState();
      this.startProgressSaveLoop();

      // History is recorded ONLY after playback genuinely starts.
      if (this.currentItem) {
        addRecentlyPlayed(this.currentItem);
      }
    });

    this.audio.addEventListener('pause', () => {
      if (this.activeMediaSessionId !== this.currentSessionId) return;
      this.clearStablePlaybackResetTimer();
      this.clearStallTimer();
      if (
        this.status !== 'error' &&
        this.status !== 'connecting' &&
        this.status !== 'idle' &&
        this.status !== 'ended'
      ) {
        this.setStatus('paused');
        this.saveCurrentProgress();
        this.stopProgressSaveLoop();
        this.updatePositionState();
      }
    });

    this.audio.addEventListener('seeked', () => {
      if (!this.isEventForCurrentSession()) return;
      this.updatePositionState();
      this.saveCurrentProgress();
    });

    this.audio.addEventListener('ratechange', () => {
      if (!this.isEventForCurrentSession()) return;
      this.updatePositionState();
    });

    this.audio.addEventListener('timeupdate', () => {
      if (!this.isEventForCurrentSession()) return;
      this.lastProgressWallClock = Date.now();
      if (isRealAudioProgressing(this.audio)) {
        handleActivePlaybackState();
      }
      const curr = this.audio.currentTime || 0;
      const finiteDur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : this.currentItem?.podcastEpisode?.durationSeconds || 0;
      if (this.callbacks.onTimeUpdate && this.currentItem?.type !== 'radio') {
        this.callbacks.onTimeUpdate(curr, finiteDur);
      }
      if (this.currentItem?.type !== 'radio') {
        this.timeUpdateListeners.forEach((listener) => listener(curr, finiteDur));
        const now = Date.now();
        if (now - this.lastPositionUpdate > 1000) {
          this.lastPositionUpdate = now;
          this.updatePositionState();
        }
      }
    });

    this.audio.addEventListener('ended', () => {
      if (!this.isEventForCurrentSession()) return;
      this.clearStablePlaybackResetTimer();
      this.clearStallTimer();

      // Unexpected `ended` on a LIVE RADIO stream is a disconnect — reconnect, NEVER say "Bölüm bitti"!
      if (this.currentItem?.type === 'radio') {
        if (this.desiredPlayback && !this.intentionalStop) {
          this.tryNextCandidate(this.currentSessionId, this.currentAttemptId);
        }
        return;
      }

      this.desiredPlayback = false;
      this.stopProgressSaveLoop();
      this.setStatus('ended');
      if (this.currentItem?.type === 'podcast' && this.currentItem.podcastEpisode) {
        const ep = this.currentItem.podcastEpisode;
        const dur =
          Number.isFinite(this.audio.duration) && this.audio.duration > 0
            ? Math.round(this.audio.duration)
            : ep.durationSeconds || 0;
        savePodcastProgress(ep.id, dur, dur, true, { ...ep, durationSeconds: dur }, {
          mediaVerifiedDuration: dur > 0,
        });
      }
      if (this.callbacks.onEnded) {
        this.callbacks.onEnded();
      }
    });

    this.audio.addEventListener('error', () => {
      if (!this.isEventForCurrentSession()) return;
      if (!this.audio.getAttribute('src') && !this.hlsInstance) return;
      if (this.status === 'idle' || this.status === 'paused' || this.status === 'ended') return;
      this.tryNextCandidate(this.currentSessionId, this.currentAttemptId);
    });
  }

  private clearWatchdogTimer() {
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private destroyHls() {
    if (this.hlsInstance) {
      try {
        this.hlsInstance.detachMedia();
        this.hlsInstance.destroy();
      } catch {
        // ignore
      }
      this.hlsInstance = null;
    }
  }

  private cleanupPlayback() {
    this.clearWatchdogTimer();
    this.clearStallTimer();
    this.clearStablePlaybackResetTimer();
    this.destroyHls();
    this.stopProgressSaveLoop();

    if (this.audio && typeof this.audio.pause === 'function') {
      try {
        this.audio.pause();
      } catch {
        // ignore
      }
    }
  }

  private setStatus(newStatus: PlaybackStatus) {
    this.status = newStatus;
    if (this.callbacks.onStatusChange) {
      this.callbacks.onStatusChange(newStatus);
    }
    this.statusListeners.forEach((listener) => {
      try {
        listener(newStatus);
      } catch {
        // ignore
      }
    });
    this.updateMediaSessionState();
    if (newStatus === 'playing' || newStatus === 'paused') {
      this.updatePositionState();
    } else if (newStatus === 'idle') {
      this.clearPositionState();
    }
  }

  private emitItemChange() {
    if (this.callbacks.onItemChange) {
      this.callbacks.onItemChange(this.currentItem);
    }
    this.itemListeners.forEach((listener) => {
      try {
        listener(this.currentItem);
      } catch {
        // ignore
      }
    });
    this.updateMediaSession();
  }

  private startProgressSaveLoop() {
    this.stopProgressSaveLoop();
    this.progressSaveTimer = setInterval(() => {
      this.saveCurrentProgress();
    }, 5000);
  }

  private stopProgressSaveLoop() {
    if (this.progressSaveTimer) {
      clearInterval(this.progressSaveTimer);
      this.progressSaveTimer = null;
    }
  }

  private saveCurrentProgress() {
    if (this.currentItem?.type === 'podcast' && this.currentItem.podcastEpisode) {
      const ep = this.currentItem.podcastEpisode;
      const currTime = Math.floor(this.audio.currentTime || 0);
      const finiteMediaDur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? Math.round(this.audio.duration)
          : 0;
      const dur = finiteMediaDur > 0 ? finiteMediaDur : ep.durationSeconds || 0;
      if (currTime > 1) {
        const isCompleted = dur > 0 && currTime <= dur + 5 ? currTime >= dur * 0.92 : false;
        savePodcastProgress(
          ep.id,
          currTime,
          dur,
          isCompleted,
          dur > 0 ? { ...ep, durationSeconds: dur } : ep,
          { mediaVerifiedDuration: finiteMediaDur > 0 }
        );
      }
    }
  }

  /**
   * Play Radio Station with typed transport-aware stream selection
   */
  public playStation(station: RadioStation) {
    this.saveCurrentProgress();
    this.currentSessionId++;
    const sessionId = this.currentSessionId;
    this.activeMediaSessionId = sessionId;
    this.currentAttemptId++;
    this.intentionalStop = false;
    this.desiredPlayback = true;
    this.setAutoplayBlocked(false);
    this.hasTriedOnDemandAlternatives = false;

    this.clickTimestamp = Date.now();
    this.clearReconnectState();
    this.cleanupPlayback();

    this.currentItem = { type: 'radio', radio: station };
    // Never leak podcast playback speed to live radio
    this.playbackRate = 1.0;
    if (this.audio) this.audio.playbackRate = 1.0;

    this.setStatus('connecting');
    this.emitItemChange();

    this.candidates = getSmartCandidatesForStation(station);

    if (this.candidates.length === 0) {
      this.handlePlaybackFailure(sessionId);
      return;
    }

    this.candidateIndex = 0;

    const stationId = station.id || station.stationuuid;
    if (stationId) {
      registerStationClick(stationId);
    }

    this.startPlaybackCurrentCandidate(sessionId);
  }

  /**
   * Play Podcast Episode
   */
  public async playPodcastEpisode(episode: PodcastEpisode) {
    this.saveCurrentProgress();
    this.currentSessionId++;
    const sessionId = this.currentSessionId;
    this.activeMediaSessionId = sessionId;
    this.currentAttemptId++;
    this.intentionalStop = false;
    this.desiredPlayback = true;
    this.setAutoplayBlocked(false);

    this.clickTimestamp = Date.now();
    this.clearReconnectState();
    this.cleanupPlayback();

    const entry = getPodcastProgressEntry(episode.id);
    const verifiedDuration =
      entry?.durationSeconds && entry.durationSeconds > 0
        ? entry.durationSeconds
        : episode.durationSeconds || 0;
    const hydratedEpisode: PodcastEpisode =
      verifiedDuration > 0 && verifiedDuration !== episode.durationSeconds
        ? { ...episode, durationSeconds: verifiedDuration }
        : episode;

    this.currentItem = { type: 'podcast', podcastEpisode: hydratedEpisode };
    this.playbackRate = this.podcastPlaybackRate;
    if (this.audio) this.audio.playbackRate = this.podcastPlaybackRate;

    this.setStatus('connecting');
    this.emitItemChange();

    const offlineBlobUrl = await getOfflineAudioUrl(episode.id);
    if (sessionId !== this.currentSessionId) return;

    const cleanUrl = (episode.audioUrl || '').trim();
    const list: StreamCandidate[] = [];
    const pushUrl = (u: string, source: StreamCandidate['source'], priority: number) => {
      if (!u || list.some((c) => c.url === u)) return;
      const transport = detectStreamTransport(u);
      list.push({ url: u, transport, source, priority, isHls: transport === 'hls' });
    };

    if (offlineBlobUrl) pushUrl(offlineBlobUrl, 'cache', 1);
    if (cleanUrl) {
      if (cleanUrl.startsWith('http://')) {
        pushUrl(cleanUrl.replace(/^http:\/\//i, 'https://'), 'upgraded_https', 10);
      }
      pushUrl(cleanUrl, 'direct', 15);
    }

    this.candidates = list;
    this.candidateIndex = 0;

    const isCompleted = Boolean(
      entry?.completed ||
        (verifiedDuration > 0 && entry && entry.timeSeconds >= verifiedDuration * 0.92)
    );
    const savedTime = isCompleted ? 0 : entry?.timeSeconds || 0;

    this.startPlaybackCurrentCandidate(sessionId, savedTime);
  }

  /**
   * Play Audiobook Chapter / Track
   */
  public async playAudiobookTrack(track: AudiobookTrack, book: Audiobook) {
    this.saveCurrentProgress();
    this.currentSessionId++;
    const sessionId = this.currentSessionId;
    this.activeMediaSessionId = sessionId;
    this.currentAttemptId++;
    this.intentionalStop = false;
    this.desiredPlayback = true;
    this.setAutoplayBlocked(false);

    this.clickTimestamp = Date.now();
    this.clearReconnectState();
    this.cleanupPlayback();

    this.currentItem = {
      type: 'audiobook',
      audiobookTrack: { book, track },
    };
    this.playbackRate = this.podcastPlaybackRate;
    if (this.audio) this.audio.playbackRate = this.podcastPlaybackRate;

    this.setStatus('connecting');
    this.emitItemChange();

    const cleanUrl = (track.listenUrl || '').trim();
    const list: StreamCandidate[] = [];
    const pushUrl = (u: string, source: StreamCandidate['source'], priority: number) => {
      if (!u || list.some((c) => c.url === u)) return;
      const transport = detectStreamTransport(u);
      list.push({ url: u, transport, source, priority, isHls: transport === 'hls' });
    };

    if (cleanUrl) {
      if (cleanUrl.startsWith('http://')) {
        pushUrl(cleanUrl.replace(/^http:\/\//i, 'https://'), 'upgraded_https', 10);
      }
      pushUrl(cleanUrl, 'direct', 15);
    }

    this.candidates = list;
    this.candidateIndex = 0;

    this.startPlaybackCurrentCandidate(sessionId);
  }

  private async startPlaybackCurrentCandidate(sessionId: number, seekToSeconds = 0) {
    if (sessionId !== this.currentSessionId || this.intentionalStop) return;

    const attemptId = ++this.currentAttemptId;
    this.clearWatchdogTimer();
    this.clearStallTimer();
    this.destroyHls();

    if (this.candidateIndex >= this.candidates.length) {
      this.handlePlaybackFailure(sessionId);
      return;
    }

    const candidate = this.candidates[this.candidateIndex];
    const currentUrl = candidate.url;

    this.watchdogStartTime = Date.now();
    this.lastProgressWallClock = Date.now();
    this.watchdogTimer = setTimeout(() => {
      if (sessionId === this.currentSessionId && attemptId === this.currentAttemptId) {
        this.tryNextCandidate(sessionId, attemptId);
      }
    }, this.startupWatchdogMs);

    let playableUrl = currentUrl;

    if (typeof window !== 'undefined') {
      if (playableUrl.startsWith('/')) {
        playableUrl = window.location.origin + playableUrl;
      } else if (
        window.location.protocol === 'https:' &&
        playableUrl.startsWith('http://') &&
        !playableUrl.includes('/api/radio/')
      ) {
        // Direct HTTP is blocked on HTTPS pages (Mixed Content). Route through first-party proxy.
        playableUrl = `${window.location.origin}/api/radio/proxy?url=${encodeURIComponent(playableUrl)}`;
      }
    }

    // Use candidate's own transport — NEVER blindly inherit station.hls onto progressive AAC/MP3 URLs!
    const isHls = candidate.transport === 'hls';

    if (this.audio && typeof this.audio.pause === 'function') {
      this.audio.pause();
    }
    const targetRate = this.currentItem?.type === 'radio' ? 1.0 : this.podcastPlaybackRate;
    this.playbackRate = targetRate;
    if (this.audio) this.audio.playbackRate = targetRate;

    if (seekToSeconds > 0 && this.audio) {
      const handleLoadedMeta = () => {
        if (sessionId !== this.currentSessionId || this.intentionalStop) return;
        try {
          const maxDur =
            Number.isFinite(this.audio.duration) && this.audio.duration > 0
              ? this.audio.duration
              : seekToSeconds;
          this.audio.currentTime = Math.max(0, Math.min(seekToSeconds, maxDur));
        } catch {
          // Ignore range error
        }
        this.audio.removeEventListener('loadedmetadata', handleLoadedMeta);
      };
      this.audio.addEventListener('loadedmetadata', handleLoadedMeta);
    }

    const handlePlayRejection = (err: any) => {
      if (
        sessionId !== this.currentSessionId ||
        attemptId !== this.currentAttemptId ||
        this.intentionalStop
      ) {
        return;
      }
      if (err?.name === 'AbortError') return;
      if (err?.name === 'NotAllowedError') {
        // Browser autoplay policy blocked playback — do NOT burn through candidates!
        this.clearWatchdogTimer();
        this.clearStallTimer();
        this.clearReconnectTimers();
        this.isReconnecting = false;
        this.desiredPlayback = false;
        this.setAutoplayBlocked(true);
        this.setStatus('paused');
        this.emitReconnectState();
        return;
      }
      console.warn('[AudioEngine] Playback error on candidate:', currentUrl, err?.message || err);
      this.tryNextCandidate(sessionId, attemptId);
    };

    const safePlay = () => {
      if (sessionId !== this.currentSessionId || attemptId !== this.currentAttemptId) return;
      const p = this.audio.play();
      if (p !== undefined) {
        p.catch(handlePlayRejection);
      }
    };

    if (isHls) {
      if (Hls.isSupported()) {
        let manifestParsed = false;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          manifestLoadingTimeOut: 4500,
          manifestLoadingMaxRetry: 1,
          levelLoadingTimeOut: 4500,
          levelLoadingMaxRetry: 1,
          fragLoadingTimeOut: 4500,
          fragLoadingMaxRetry: 1,
          maxBufferLength: 8,
          maxMaxBufferLength: 16,
          maxBufferSize: 10 * 1024 * 1024,
          backBufferLength: 0,
        });
        this.hlsInstance = hls;
        hls.loadSource(playableUrl);
        hls.attachMedia(this.audio);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          manifestParsed = true;
          if (sessionId === this.currentSessionId && attemptId === this.currentAttemptId) {
            safePlay();
          }
        });
        hls.on(Hls.Events.ERROR, (_: any, data: any) => {
          if (sessionId !== this.currentSessionId || attemptId !== this.currentAttemptId) return;
          if (data.fatal) {
            console.warn(
              '[AudioEngine] Fatal HLS error on candidate:',
              currentUrl,
              data.type,
              data.details
            );
            this.destroyHls();
            this.tryNextCandidate(sessionId, attemptId);
          }
        });
        const unlockPromise = this.audio.play();
        if (unlockPromise !== undefined) {
          unlockPromise.catch((err) => {
            if (sessionId !== this.currentSessionId || attemptId !== this.currentAttemptId) return;
            if (err?.name === 'NotAllowedError') {
              handlePlayRejection(err);
              return;
            }
            if (manifestParsed && err?.name !== 'AbortError') {
              this.tryNextCandidate(sessionId, attemptId);
            }
          });
        }
      } else if (this.audio.canPlayType('application/vnd.apple.mpegurl')) {
        this.audio.src = playableUrl;
        safePlay();
      } else {
        // Browser lacks HLS support — skip directly to next candidate instead of failing on progressive element
        this.tryNextCandidate(sessionId, attemptId);
      }
    } else {
      this.audio.src = playableUrl;
      safePlay();
    }
  }

  private tryNextCandidate(sessionId: number, attemptId?: number) {
    if (sessionId !== this.currentSessionId || this.intentionalStop) return;
    if (attemptId !== undefined && attemptId !== this.currentAttemptId) return;

    this.clearWatchdogTimer();
    this.clearStallTimer();
    this.destroyHls();

    if (this.currentItem?.type === 'radio' && this.currentItem.radio) {
      const stationId = this.currentItem.radio.id || this.currentItem.radio.stationuuid;
      const failed = this.candidates[this.candidateIndex];
      if (failed) {
        invalidateWorkingStream(stationId, failed.url);
      }
    }

    this.candidateIndex++;

    if (this.candidateIndex < this.candidates.length) {
      this.startPlaybackCurrentCandidate(sessionId);
    } else if (
      this.currentItem?.type === 'radio' &&
      this.currentItem.radio?.stationuuid &&
      !this.hasTriedOnDemandAlternatives
    ) {
      this.hasTriedOnDemandAlternatives = true;
      const uuid = this.currentItem.radio.stationuuid;
      const guardedAttempt = this.currentAttemptId;
      fetchOnDemandRadioBrowserAlternatives(uuid)
        .then((freshCandidates) => {
          if (
            sessionId !== this.currentSessionId ||
            guardedAttempt !== this.currentAttemptId ||
            this.intentionalStop
          ) {
            return;
          }
          const newOnes = freshCandidates.filter(
            (cand) => !this.candidates.some((c) => c.url === cand.url)
          );
          if (newOnes.length > 0) {
            for (const cand of newOnes) {
              this.candidates.push(cand);
              this.candidates.push({
                url: `/api/radio/proxy?url=${encodeURIComponent(cand.url)}`,
                transport: cand.transport,
                audioCodec: cand.audioCodec,
                source: 'proxy',
                priority: 35,
                isHls: cand.transport === 'hls',
              });
            }
            this.startPlaybackCurrentCandidate(sessionId);
          } else {
            this.handlePlaybackFailure(sessionId);
          }
        })
        .catch(() => {
          if (sessionId === this.currentSessionId && !this.intentionalStop) {
            this.handlePlaybackFailure(sessionId);
          }
        });
    } else {
      this.handlePlaybackFailure(sessionId);
    }
  }

  private handlePlaybackFailure(sessionId: number) {
    if (sessionId !== this.currentSessionId || this.intentionalStop) return;

    this.cleanupPlayback();

    if (this.currentItem?.type === 'radio' && this.desiredPlayback) {
      if (!this.isNavigatorOnline()) {
        this.waitingForOnline = true;
        this.isReconnecting = true;
        this.reconnectNextInSec = 0;
        this.setStatus('connecting');
        this.emitReconnectState();
        return;
      }

      if (this.reconnectAttempt < this.maxReconnectAttempts) {
        this.scheduleReconnect(sessionId);
        return;
      }

      this.clearReconnectTimers();
      this.isReconnecting = false;
      this.waitingForOnline = false;
      this.exhaustedReconnect = true;
      this.reconnectNextInSec = 0;
      this.emitReconnectState();
    } else {
      this.clearReconnectState();
    }

    this.setStatus('error');
    this.updateMediaSessionHandlers();
    const errMsg =
      this.currentItem?.type === 'radio'
        ? 'Bu radyo istasyonunun yayın akışına şu anda ulaşılamıyor. Yayıncı sunucusu geçici olarak kapalı olabilir veya format tarayıcınızda desteklenmiyor.'
        : 'Medya dosyası oynatılamadı. Lütfen internet bağlantınızı kontrol edin.';
    if (this.callbacks.onError) {
      this.callbacks.onError(errMsg);
    }
  }

  private scheduleReconnect(sessionId: number) {
    this.clearReconnectTimers();
    this.isReconnecting = true;
    this.waitingForOnline = false;
    this.exhaustedReconnect = false;
    const delayMs = computeReconnectDelayMs(this.reconnectAttempt);
    this.reconnectDelayMs = delayMs;
    this.reconnectScheduledAt = Date.now();
    this.reconnectNextInSec = Math.max(1, Math.ceil(delayMs / 1000));
    this.setStatus('connecting');

    this.emitReconnectState();

    this.reconnectCountdownTimer = setInterval(() => {
      if (sessionId !== this.currentSessionId || this.intentionalStop) {
        this.clearReconnectState();
        return;
      }
      const remMs = Math.max(0, this.reconnectScheduledAt + this.reconnectDelayMs - Date.now());
      this.reconnectNextInSec = Math.ceil(remMs / 1000);
      this.emitReconnectState();
    }, 500);

    this.reconnectTimer = setTimeout(() => {
      if (sessionId !== this.currentSessionId || this.intentionalStop) return;
      if (!this.isNavigatorOnline()) {
        this.clearReconnectTimers();
        this.waitingForOnline = true;
        this.isReconnecting = true;
        this.reconnectNextInSec = 0;
        this.emitReconnectState();
        return;
      }
      this.clearReconnectTimers();
      this.reconnectAttempt++;
      this.candidateIndex = 0;
      this.startPlaybackCurrentCandidate(sessionId);
    }, delayMs);
  }

  public clearReconnectState() {
    this.clearReconnectTimers();
    this.isReconnecting = false;
    this.waitingForOnline = false;
    this.exhaustedReconnect = false;
    this.reconnectAttempt = 0;
    this.reconnectNextInSec = 0;
    this.reconnectScheduledAt = 0;
    this.reconnectDelayMs = 0;
    this.emitReconnectState();
  }

  private clearReconnectTimers() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.reconnectCountdownTimer) {
      clearInterval(this.reconnectCountdownTimer);
      this.reconnectCountdownTimer = null;
    }
  }

  private emitReconnectState() {
    if (this.callbacks.onReconnectChange) {
      this.callbacks.onReconnectChange(this.getReconnectState());
    }
  }

  public getReconnectState(): ReconnectState {
    return {
      isReconnecting: this.isReconnecting,
      attempt: this.reconnectAttempt,
      maxAttempts: this.maxReconnectAttempts,
      nextRetrySeconds: this.reconnectNextInSec,
      waitingForOnline: this.waitingForOnline,
      exhausted: this.exhaustedReconnect,
    };
  }

  // --- Sleep Timer with 30s Gradual Fade-out ---
  public startSleepTimer(durationMinutes: number, onComplete?: () => void) {
    this.cancelSleepTimer();
    if (durationMinutes <= 0) return;

    this.sleepTimerTotalDurationMinutes = durationMinutes;
    this.sleepTimerEndAt = Date.now() + durationMinutes * 60 * 1000;
    this.originalVolumeBeforeFade = this.audio.volume || 0.8;
    this.isFadingOut = false;

    this.emitSleepTimerState();

    this.sleepTimerInterval = setInterval(() => {
      const remainingMs = this.sleepTimerEndAt - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

      if (remainingSec <= 30 && remainingSec > 0) {
        this.isFadingOut = true;
        const ratio = remainingSec / 30;
        this.audio.volume = Math.max(0, this.originalVolumeBeforeFade * ratio);
      } else if (remainingSec > 30) {
        this.isFadingOut = false;
      }

      this.emitSleepTimerState();

      if (remainingSec <= 0) {
        this.cancelSleepTimer();
        this.intentionalStop = true;
        this.desiredPlayback = false;
        this.currentSessionId++;
        this.clearReconnectState();
        this.cleanupPlayback();
        this.saveCurrentProgress();
        this.setStatus('paused');
        this.audio.volume = this.originalVolumeBeforeFade;
        this.isFadingOut = false;
        if (onComplete) onComplete();
      }
    }, 1000);
  }

  public cancelSleepTimer() {
    if (this.sleepTimerInterval) {
      clearInterval(this.sleepTimerInterval);
      this.sleepTimerInterval = null;
    }
    if (this.isFadingOut) {
      this.audio.volume = this.originalVolumeBeforeFade;
      this.isFadingOut = false;
    }
    this.sleepTimerEndAt = 0;
    this.sleepTimerTotalDurationMinutes = 0;
    this.emitSleepTimerState();
  }

  public getSleepTimerRemainingSec(): number {
    if (!this.sleepTimerEndAt) return 0;
    return Math.max(0, Math.ceil((this.sleepTimerEndAt - Date.now()) / 1000));
  }

  public isSleepTimerActive(): boolean {
    return this.sleepTimerEndAt > Date.now();
  }

  private emitSleepTimerState() {
    if (this.callbacks.onSleepTimerTick) {
      const rem = this.getSleepTimerRemainingSec();
      this.callbacks.onSleepTimerTick({
        active: rem > 0,
        durationMinutes: this.sleepTimerTotalDurationMinutes,
        remainingSeconds: rem,
        isFadingOut: this.isFadingOut,
      });
    }
  }

  public pause(): void {
    this.intentionalStop = true;
    this.desiredPlayback = false;
    this.clearReconnectState();
    this.clearWatchdogTimer();
    this.clearStallTimer();
    this.clearStablePlaybackResetTimer();
    this.stopProgressSaveLoop();
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    } catch {
      // ignore
    }
    try {
      this.audio.pause();
    } catch {
      // ignore
    }
    this.saveCurrentProgress();
    this.setStatus('paused');
    this.updatePositionState();
  }

  public cancelConnection(): void {
    this.intentionalStop = true;
    this.desiredPlayback = false;
    this.currentSessionId++;
    this.currentAttemptId++;
    this.clearReconnectState();
    this.cleanupPlayback();
    this.setStatus('paused');
  }

  public resume(): void {
    if (!this.currentItem) return;
    if (this.status === 'playing' && !this.audio.paused) return;

    this.intentionalStop = false;
    this.desiredPlayback = true;
    this.setAutoplayBlocked(false);
    this.clearReconnectState();

    // Live radio: always reconnect cleanly to the live edge when paused/dropped/error
    if (this.currentItem.type === 'radio' && this.currentItem.radio) {
      this.playStation(this.currentItem.radio);
      return;
    }

    if (this.audio.src && this.status !== 'error' && this.status !== 'ended') {
      const sessionId = ++this.currentSessionId;
      this.activeMediaSessionId = sessionId;
      const attemptId = ++this.currentAttemptId;
      this.setStatus('connecting');
      const p = this.audio.play();
      if (p !== undefined) {
        p.then(() => {
          if (
            sessionId !== this.currentSessionId ||
            attemptId !== this.currentAttemptId ||
            this.intentionalStop
          ) {
            return;
          }
          this.setStatus('playing');
        }).catch((err: any) => {
          if (
            sessionId !== this.currentSessionId ||
            attemptId !== this.currentAttemptId ||
            this.intentionalStop
          ) {
            return;
          }
          if (err?.name === 'NotAllowedError') {
            this.desiredPlayback = false;
            this.setAutoplayBlocked(true);
            this.setStatus('paused');
          } else if (err?.name !== 'AbortError') {
            this.tryNextCandidate(sessionId, attemptId);
          } else {
            this.setStatus('paused');
          }
        });
      }
    } else if (this.currentItem.type === 'podcast' && this.currentItem.podcastEpisode) {
      this.playPodcastEpisode(this.currentItem.podcastEpisode);
    } else if (this.currentItem.type === 'audiobook' && this.currentItem.audiobookTrack) {
      this.playAudiobookTrack(
        this.currentItem.audiobookTrack.track,
        this.currentItem.audiobookTrack.book
      );
    }
  }

  public togglePlayPause(): void {
    if (this.status === 'playing') {
      this.pause();
    } else if (this.status === 'connecting' || this.status === 'buffering') {
      this.cancelConnection();
    } else {
      this.resume();
    }
  }

  public seek(seconds: number) {
    if (this.audio && Number.isFinite(seconds) && this.currentItem?.type !== 'radio') {
      const dur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : this.currentItem?.podcastEpisode?.durationSeconds || seconds;
      const target = Math.max(0, Math.min(seconds, dur));
      try {
        this.audio.currentTime = target;
      } catch {
        // ignore
      }
      this.saveCurrentProgress();
    }
  }

  public seekRelative(deltaSeconds: number) {
    if (this.audio && Number.isFinite(deltaSeconds) && this.currentItem?.type !== 'radio') {
      const dur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : this.currentItem?.podcastEpisode?.durationSeconds || 0;
      const curr = this.audio.currentTime || 0;
      const target =
        dur > 0 ? Math.max(0, Math.min(curr + deltaSeconds, dur)) : Math.max(0, curr + deltaSeconds);
      try {
        this.audio.currentTime = target;
      } catch {
        // ignore
      }
      this.saveCurrentProgress();
    }
  }

  public setPlaybackRate(rate: number) {
    const safeRate = Math.max(0.5, Math.min(3.0, rate));
    if (this.currentItem?.type === 'radio') {
      this.playbackRate = 1.0;
      if (this.audio) this.audio.playbackRate = 1.0;
      return;
    }
    this.podcastPlaybackRate = safeRate;
    this.playbackRate = safeRate;
    if (this.audio) {
      this.audio.playbackRate = safeRate;
    }
    if (this.callbacks.onPlaybackRateChange) {
      this.callbacks.onPlaybackRateChange(safeRate);
    }
  }

  public getPlaybackRate(): number {
    return this.currentItem?.type === 'radio' ? 1.0 : this.podcastPlaybackRate;
  }

  public stop() {
    this.intentionalStop = true;
    this.desiredPlayback = false;
    this.currentSessionId++;
    this.currentAttemptId++;
    this.setAutoplayBlocked(false);
    this.clearReconnectState();
    this.saveCurrentProgress();
    this.cleanupPlayback();
    if (this.audio && typeof this.audio.removeAttribute === 'function') {
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    this.setStatus('idle');
  }

  public setVolume(volume: number) {
    const v = Math.max(0, Math.min(1, volume));
    this.originalVolumeBeforeFade = v;
    if (!this.isFadingOut) {
      this.audio.volume = v;
    }
    try {
      localStorage.setItem('player-volume', v.toString());
    } catch {
      // ignore
    }
  }

  public toggleMute(): boolean {
    this.audio.muted = !this.audio.muted;
    return this.audio.muted;
  }

  public getVolume(): number {
    return this.audio.volume;
  }

  public isMuted(): boolean {
    return this.audio.muted;
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }

  public getCurrentItem(): PlayableItem | null {
    return this.currentItem;
  }

  public getAudioElement(): HTMLAudioElement {
    return this.audio;
  }

  public getAudioAnalyser(): AnalyserNode | null {
    return null;
  }

  public getDebugInfo(): AudioEngineDebugInfo {
    const remainingWatchdog =
      this.watchdogStartTime > 0
        ? Math.max(0, Math.ceil((this.startupWatchdogMs - (Date.now() - this.watchdogStartTime)) / 1000))
        : 0;

    let currentTitle = 'Yok';
    if (this.currentItem?.type === 'radio') {
      currentTitle = this.currentItem.radio?.name || 'Radyo';
    } else if (this.currentItem?.type === 'podcast') {
      currentTitle = this.currentItem.podcastEpisode?.title || 'Podcast';
    } else if (this.currentItem?.type === 'audiobook') {
      currentTitle = this.currentItem.audiobookTrack?.track.title || 'Sesli Kitap';
    }

    const activeCand = this.candidates[this.candidateIndex];

    return {
      status: this.status,
      mode: this.currentItem ? this.currentItem.type : null,
      currentTitle,
      currentUrl: activeCand?.url || 'Yok',
      currentTransport: activeCand?.transport || 'none',
      candidateIndex: this.candidateIndex,
      totalCandidates: this.candidates.length,
      candidates: this.candidates.map((c) => c.url),
      watchdogRemainingSec: this.status === 'connecting' ? remainingWatchdog : 0,
      volume: this.audio.volume,
      muted: this.audio.muted,
      readyState: this.audio.readyState,
      networkState: this.audio.networkState,
      hlsActive: Boolean(this.hlsInstance),
      errorCode: this.audio.error ? this.audio.error.code : null,
      errorMessage: this.audio.error ? this.audio.error.message : null,
      startupDurationMs: this.startupDurationMs,
      sessionId: this.currentSessionId,
      attemptId: this.currentAttemptId,
      reconnectAttempt: this.reconnectAttempt,
      isReconnecting: this.isReconnecting,
      waitingForOnline: this.waitingForOnline,
      autoplayBlocked: this.autoplayBlocked,
      sleepTimerRemainingSec: this.getSleepTimerRemainingSec(),
    };
  }

  private setMediaSessionHandler(
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null
  ) {
    if (
      'mediaSession' in navigator &&
      typeof navigator.mediaSession.setActionHandler === 'function'
    ) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Unsupported action in this browser/OS
      }
    }
  }

  private updateMediaSessionState() {
    if ('mediaSession' in navigator) {
      try {
        if (this.status === 'playing' || this.status === 'connecting' || this.status === 'buffering') {
          navigator.mediaSession.playbackState = 'playing';
        } else if (this.status === 'paused' || this.status === 'error') {
          navigator.mediaSession.playbackState = 'paused';
        } else if (this.status === 'idle') {
          navigator.mediaSession.playbackState = 'none';
        }
      } catch {
        // ignore
      }
    }
  }

  private getArtworkList(rawUrl?: string): MediaImage[] {
    let resolvedUrl = '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://radiocast.app';
    const fallbackUrl = new URL('/favicon.svg', origin).href;

    if (rawUrl && typeof rawUrl === 'string' && rawUrl.trim()) {
      const trimmed = rawUrl.trim();
      if (trimmed.startsWith('data:')) {
        resolvedUrl = trimmed;
      } else {
        try {
          resolvedUrl = new URL(trimmed, origin).href;
        } catch {
          resolvedUrl = fallbackUrl;
        }
      }
    } else {
      resolvedUrl = fallbackUrl;
    }

    const lower = resolvedUrl.toLowerCase();
    const type = lower.endsWith('.svg')
      ? 'image/svg+xml'
      : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
      ? 'image/jpeg'
      : 'image/png';

    return [
      { src: resolvedUrl, sizes: '96x96', type },
      { src: resolvedUrl, sizes: '128x128', type },
      { src: resolvedUrl, sizes: '192x192', type },
      { src: resolvedUrl, sizes: '256x256', type },
      { src: resolvedUrl, sizes: '384x384', type },
      { src: resolvedUrl, sizes: '512x512', type },
    ];
  }

  public clearPositionState() {
    if (
      'mediaSession' in navigator &&
      typeof (navigator.mediaSession as any).setPositionState === 'function'
    ) {
      try {
        (navigator.mediaSession as any).setPositionState();
      } catch {
        try {
          (navigator.mediaSession as any).setPositionState({});
        } catch {
          // ignore
        }
      }
    }
  }

  public updatePositionState() {
    if (
      !('mediaSession' in navigator) ||
      typeof (navigator.mediaSession as any).setPositionState !== 'function'
    ) {
      return;
    }
    if (!this.currentItem || this.currentItem.type === 'radio') {
      this.clearPositionState();
      return;
    }

    try {
      const rawDur = this.audio.duration || this.currentItem.podcastEpisode?.durationSeconds || 0;
      const rawPos = this.audio.currentTime || 0;
      const rate = this.audio.playbackRate || this.playbackRate || 1.0;

      if (isFinite(rawDur) && rawDur > 0 && isFinite(rawPos) && rawPos >= 0) {
        const position = Math.min(rawPos, rawDur);
        (navigator.mediaSession as any).setPositionState({
          duration: rawDur,
          playbackRate: Math.max(0.25, Math.min(rate, 4.0)),
          position,
        });
      }
    } catch {
      // Browser might reject out-of-range position
    }
  }

  public updateMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) {
      return;
    }

    if (typeof this.callbacks.onNext === 'function') {
      this.setMediaSessionHandler('nexttrack', () => {
        this.callbacks.onNext?.();
      });
    } else {
      this.setMediaSessionHandler('nexttrack', null);
    }

    if (typeof this.callbacks.onPrevious === 'function') {
      this.setMediaSessionHandler('previoustrack', () => {
        this.callbacks.onPrevious?.();
      });
    } else {
      this.setMediaSessionHandler('previoustrack', null);
    }

    if (
      this.currentItem &&
      (this.currentItem.type === 'podcast' || this.currentItem.type === 'audiobook')
    ) {
      this.setMediaSessionHandler('seekbackward', (details: any) => {
        const offset = details?.seekOffset || 15;
        this.seekRelative(-offset);
      });
      this.setMediaSessionHandler('seekforward', (details: any) => {
        const offset = details?.seekOffset || 30;
        this.seekRelative(offset);
      });
      this.setMediaSessionHandler('seekto', (details: any) => {
        if (details && typeof details.seekTime === 'number') {
          this.seek(details.seekTime);
        }
      });
    } else {
      this.setMediaSessionHandler('seekbackward', null);
      this.setMediaSessionHandler('seekforward', null);
      this.setMediaSessionHandler('seekto', null);
    }
  }

  private updateMediaSession() {
    if (!('mediaSession' in navigator) || !this.currentItem) {
      return;
    }

    let title = 'RadioCast';
    let artist = 'Canlı Yayın';
    const album = 'RadioCast';
    let rawCoverUrl = '/favicon.svg';

    if (this.currentItem.type === 'radio' && this.currentItem.radio) {
      title = this.currentItem.radio.name || 'Canlı Radyo';
      const country = this.currentItem.radio.country;
      artist = country ? `${country} • Canlı Radyo` : 'Canlı Radyo';
      rawCoverUrl = this.currentItem.radio.favicon || rawCoverUrl;
    } else if (this.currentItem.type === 'podcast' && this.currentItem.podcastEpisode) {
      title = this.currentItem.podcastEpisode.title || 'Podcast Bölümü';
      artist = this.currentItem.podcastEpisode.showTitle || 'Podcast';
      rawCoverUrl = this.currentItem.podcastEpisode.coverUrl || rawCoverUrl;
    } else if (this.currentItem.type === 'audiobook' && this.currentItem.audiobookTrack) {
      title = this.currentItem.audiobookTrack.track.title || 'Sesli Kitap';
      artist =
        this.currentItem.audiobookTrack.book.authors ||
        this.currentItem.audiobookTrack.book.title ||
        'Sesli Kitap';
      rawCoverUrl = this.currentItem.audiobookTrack.book.cover || rawCoverUrl;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album,
        artwork: this.getArtworkList(rawCoverUrl),
      });
    } catch {
      // ignore metadata errors
    }

    this.updateMediaSessionState();
    this.updateMediaSessionHandlers();
    this.updatePositionState();
  }
}

export const audioEngine = new AudioEngine();
