import { useEffect, useRef } from "react";

export function useWebcam() {
  const videoRef = useRef(null);

  useEffect(() => {
    let stream, cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { width: 640, height: 480 } })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => alert("Could not open the camera. Allow camera access in your browser."));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Returns a JPEG Blob of the current frame
  const snap = () =>
    new Promise((resolve) => {
      const v = videoRef.current;
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      c.toBlob(resolve, "image/jpeg", 0.9);
    });

  return { videoRef, snap };
}

export function Video({ videoRef }) {
  return <video ref={videoRef} autoPlay playsInline muted className="video" />;
}
