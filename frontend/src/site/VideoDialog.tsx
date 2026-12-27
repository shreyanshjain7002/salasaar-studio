import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { SalasarNativeReelPlayer } from '@/containers/hub/SalasarNativeReelPlayer';
import { Dialog } from './Dialog';

export interface Playing {
  url: string;
  title: string;
  poster: string | null;
  /** A video file we host, as opposed to an Instagram or YouTube embed. */
  native: boolean;
}

export function VideoDialog({ video, onClose }: { video: Playing; onClose: () => void }) {
  const { title, poster } = video;
  return (
    <Dialog label={title} onClose={onClose} className={video.native ? 'sheet--video sheet--clip' : 'sheet--video'}>
      {video.native ? (
        <SalasarNativeReelPlayer src={video.url} title={title} poster={poster} autoPlay />
      ) : (
        <EmbeddedMediaPlayer url={video.url} title={title} poster={poster} autoPlay />
      )}
      <h2>{title}</h2>
    </Dialog>
  );
}
