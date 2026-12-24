"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Kết quả của một lần quét, để dialog báo ngay dưới khung hình. */
export type CameraScanFeedback = { ok: boolean; text: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Số chiếc đã quét / tối đa, hiện ở đầu dialog. Không có `max` (quầy: quét tới khi bấm Xong) thì không tự đóng. */
  scanned: number;
  max?: number;
  /** Gọi với nội dung QR vừa đọc; trả câu báo đã thêm hay bị từ chối. */
  onDetected: (code: string) => Promise<CameraScanFeedback>;
};

// Cùng một mã nằm trong khung hình sẽ bị đọc liên tục: bỏ qua lần đọc lại trong khoảng này.
const SAME_CODE_COOLDOWN_MS = 2500;

/**
 * Quét QR nhãn chiếc bằng camera, liên tục: mỗi mã đọc được chuyển cho `onDetected` (cùng đường kiểm như gõ tay),
 * dialog mở tới khi người dùng đóng hoặc đủ số chiếc. `qr-scanner` dùng BarcodeDetector của trình duyệt nếu có,
 * không thì tự giải mã trong worker, nên chạy được cả Safari. Import động để không vào bundle trang nào chưa mở camera.
 */
export function SerialCameraDialog({ open, onOpenChange, title, scanned, max, onDetected }: Props) {
  // Đủ số chiếc thì tự đóng.
  useEffect(() => {
    if (open && max !== undefined && max > 0 && scanned >= max) onOpenChange(false);
  }, [open, scanned, max, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Cột grid tối thiểu 0: video có kích thước gốc lớn, không được đẩy dialog rộng ra ngoài khung.
        className="grid-cols-[minmax(0,1fr)] sm:max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>Quét QR bằng camera</DialogTitle>
          <DialogDescription className="truncate">
            {title} · Đã quét {max === undefined ? scanned : `${scanned}/${max}`}
          </DialogDescription>
        </DialogHeader>
        {/* Nội dung dialog bị gỡ khi đóng: mỗi lần mở là một lần bật camera và state mới. */}
        <CameraView onDetected={onDetected} autoClose={max !== undefined} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Xong
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Camera chỉ mở được trên https hoặc localhost. */
function cameraUnavailableReason(): string | null {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return "Trình duyệt chỉ cho mở camera trên https hoặc localhost.";
  }
  return null;
}

function CameraView({ onDetected, autoClose }: { onDetected: Props["onDetected"]; autoClose: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [unavailable] = useState(cameraUnavailableReason);
  const [starting, setStarting] = useState(!unavailable);
  const [error, setError] = useState<string | null>(unavailable);
  const [feedback, setFeedback] = useState<CameraScanFeedback | null>(null);
  // Scanner tạo một lần mỗi lần mở: đọc callback mới nhất qua ref.
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    const video = videoRef.current;
    if (unavailable || !video) return;
    let disposed = false;
    let scanner: { stop: () => void; destroy: () => void } | null = null;
    let last = { code: "", at: 0 };
    let busy = false;

    void (async () => {
      try {
        const { default: QrScanner } = await import("qr-scanner");
        if (disposed) return;
        const instance = new QrScanner(
          video,
          (result) => {
            const code = result.data.trim();
            const now = Date.now();
            if (!code || busy) return;
            if (code === last.code && now - last.at < SAME_CODE_COOLDOWN_MS) return;
            last = { code, at: now };
            busy = true;
            void onDetectedRef
              .current(code)
              .then((fb) => !disposed && setFeedback(fb))
              .finally(() => {
                busy = false;
              });
          },
          {
            preferredCamera: "environment",
            highlightScanRegion: true,
            highlightCodeOutline: true,
            maxScansPerSecond: 8,
            returnDetailedScanResult: true,
          },
        );
        scanner = instance;
        await instance.start();
        if (!disposed) setStarting(false);
      } catch (e) {
        if (disposed) return;
        const name = e instanceof Error ? e.name : String(e);
        setError(
          /NotAllowed|Permission/i.test(name)
            ? "Chưa được cấp quyền dùng camera. Bật quyền camera cho trang này rồi thử lại."
            : /NotFound|no camera/i.test(name)
              ? "Không tìm thấy camera trên thiết bị này."
              : "Không mở được camera.",
        );
        setStarting(false);
      }
    })();

    return () => {
      disposed = true;
      scanner?.stop();
      scanner?.destroy();
    };
  }, [unavailable]);

  return (
    <>
      {/* Khung vuông, không cao quá màn hình (chừa chỗ cho tiêu đề và nút). */}
      <div className="relative mx-auto aspect-square w-full max-w-[min(100%,calc(100dvh-16rem))] overflow-hidden rounded-lg bg-black">
        <video ref={videoRef} className="absolute inset-0 size-full object-cover" muted playsInline />
        {starting && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <Loader2 className="size-6 animate-spin" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">{error}</div>
        )}
      </div>
      {feedback ? (
        <p className={`flex items-start gap-1.5 text-sm ${feedback.ok ? "text-emerald-600" : "text-destructive"}`}>
          {feedback.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
          {feedback.text}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {autoClose
            ? "Đưa nhãn QR của từng chiếc vào khung. Quét liên tục, đủ số chiếc thì tự đóng."
            : "Đưa nhãn QR của từng chiếc vào khung. Quét liên tục, xong thì bấm Xong."}
        </p>
      )}
    </>
  );
}
