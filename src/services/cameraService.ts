export type CameraErrorCode = 'denied' | 'not_found' | 'unsupported' | 'generic';

export interface CameraInitResult {
  stream: MediaStream | null;
  errorCode: CameraErrorCode | null;
}

class CameraService {
  private activeStream: MediaStream | null = null;
  private intentionallyStoppedStreams = new WeakSet<MediaStream>();

  public isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );
  }

  public isStreamStoppedIntentionally(stream: MediaStream): boolean {
    return this.intentionallyStoppedStreams.has(stream);
  }

  public async requestCamera(): Promise<CameraInitResult> {
    if (!this.isSupported()) {
      return { stream: null, errorCode: 'unsupported' };
    }

    this.stopCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 60 },
          facingMode: 'user',
        },
        audio: false,
      });
      this.activeStream = stream;
      return { stream, errorCode: null };
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return { stream: null, errorCode: 'denied' };
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return { stream: null, errorCode: 'not_found' };
      }
      return { stream: null, errorCode: 'generic' };
    }
  }

  public getActiveStream(): MediaStream | null {
    return this.activeStream;
  }

  public attachToVideo(videoEl: HTMLVideoElement, stream: MediaStream): Promise<void> {
    return new Promise((resolve, reject) => {
      videoEl.srcObject = stream;
      videoEl.playsInline = true;
      videoEl.muted = true;

      const onLoaded = () => {
        cleanup();
        void videoEl
          .play()
          .then(() => resolve())
          .catch((e) => reject(e));
      };

      const onError = () => {
        cleanup();
        reject(new Error('Video playback error'));
      };

      const cleanup = () => {
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        videoEl.removeEventListener('error', onError);
      };

      if (videoEl.readyState >= 1) {
        onLoaded();
      } else {
        videoEl.addEventListener('loadedmetadata', onLoaded);
        videoEl.addEventListener('error', onError);
      }
    });
  }

  public stopCamera(): void {
    if (this.activeStream) {
      const stream = this.activeStream;
      this.intentionallyStoppedStreams.add(stream);
      this.activeStream = null;
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
    }
  }
}

export const cameraService = new CameraService();
