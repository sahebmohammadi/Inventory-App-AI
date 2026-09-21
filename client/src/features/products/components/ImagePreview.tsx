import { ImageOff } from "lucide-react";
import { useState } from "react";

/** A small preview of the image URL being typed; a placeholder when it is empty or won't load. */
export function ImagePreview({ url }: { url: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmed = url.trim();
  if (!trimmed) return null;

  const failed = failedUrl === trimmed;
  return (
    <div className="flex size-20 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
      {failed ? (
        <ImageOff aria-label="Image could not be loaded" className="size-6 text-muted-foreground" />
      ) : (
        <img
          src={trimmed}
          alt="Product preview"
          className="size-full object-cover"
          onError={() => setFailedUrl(trimmed)}
        />
      )}
    </div>
  );
}
