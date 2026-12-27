import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AbsoluteFill,
  Html5Audio,
  cancelRender,
  continueRender,
  delayRender,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export type FacelessBridgeProps = {
  projectUrl: string;
  audioUrl?: string;
  qs?: string;
  startSec?: number;
  durationSec?: number;
  fps?: number;
};

export const FacelessBridge: React.FC<FacelessBridgeProps> = ({
  projectUrl,
  audioUrl,
  qs = '',
  startSec = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = startSec + frame / fps;

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const [bootHandle] = useState(() =>
    delayRender('Waiting for faceless-shorts project boot')
  );
  const bootDoneRef = useRef(false);

  useEffect(() => {
    const finishBoot = (err?: string) => {
      if (bootDoneRef.current) return;
      bootDoneRef.current = true;
      if (err) {
        cancelRender(new Error(`faceless-shorts boot failed: ${err}`));
        return;
      }
      setReady(true);
      continueRender(bootHandle);
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data?.type === 'fs-ready') {
        finishBoot();
      } else if (ev.data?.type === 'fs-error') {
        finishBoot(String(ev.data.error || 'unknown error'));
      }
    };

    window.addEventListener('message', onMessage);
    const timeout = setTimeout(() => {
      finishBoot('timeout waiting for OP.ready inside iframe');
    }, 60000);

    return () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timeout);
    };
  }, [bootHandle]);

  useLayoutEffect(() => {
    if (!ready) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;

    const handle = delayRender(`Drawing frame ${frame} (t=${t.toFixed(3)})`);
    let finished = false;
    const finish = (err?: string) => {
      if (finished) return;
      finished = true;
      if (err) {
        cancelRender(new Error(`faceless-shorts draw failed at frame ${frame}: ${err}`));
        return;
      }
      continueRender(handle);
    };

    const onDrawn = (ev: MessageEvent) => {
      if (ev.source !== win) return;
      if (ev.data?.type === 'fs-drawn' && ev.data.id === frame) {
        window.removeEventListener('message', onDrawn);
        finish();
      } else if (ev.data?.type === 'fs-error') {
        window.removeEventListener('message', onDrawn);
        finish(String(ev.data.error || 'draw error'));
      }
    };

    window.addEventListener('message', onDrawn);
    win.postMessage({ type: 'fs-draw', t, id: frame }, '*');

    const guard = setTimeout(() => {
      window.removeEventListener('message', onDrawn);
      finish();
    }, 15000);

    return () => {
      clearTimeout(guard);
      window.removeEventListener('message', onDrawn);
      finish();
    };
  }, [ready, frame, t]);

  if (!projectUrl) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: '#111',
          color: '#fff',
          justifyContent: 'center',
          alignItems: 'center',
          fontFamily: 'sans-serif',
          fontSize: 42,
        }}
      >
        Missing projectUrl prop
      </AbsoluteFill>
    );
  }

  const sep = projectUrl.includes('?') ? '&' : '?';
  const iframeSrc = `${projectUrl}${sep}capture=1${qs}`;
  const trimBefore = Math.max(0, Math.round(startSec * fps));

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        title="Faceless Short Canvas"
        style={{
          width: 1080,
          height: 1920,
          border: 0,
          display: 'block',
          overflow: 'hidden',
          backgroundColor: '#000',
        }}
      />
      {audioUrl ? <Html5Audio src={audioUrl} trimBefore={trimBefore} /> : null}
    </AbsoluteFill>
  );
};
