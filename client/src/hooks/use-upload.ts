import { useState, useCallback } from "react";

export function useUploadFile() {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const mutateAsync = useCallback(async (files: File | File[]): Promise<{ url?: string; urls?: string[] }> => {
    setIsPending(true);
    setError(null);
    try {
      const formData = new FormData();
      const fileArray = Array.isArray(files) ? files : [files];
      const isMultiple = fileArray.length > 1;
      
      if (isMultiple) {
        // Multiple files → upload-multiple endpoint
        fileArray.forEach(f => formData.append("files", f));
      } else {
        // Single file → single upload endpoint
        formData.append("file", fileArray[0]);
      }

      const endpoint = isMultiple ? "/api/upload-multiple" : "/api/upload";
      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        let errMessage = "Upload failed";
        try {
          const errData = await response.json();
          if (errData.message) errMessage = errData.message;
        } catch (e) {}
        throw new Error(errMessage);
      }

      const data = await response.json();
      
      if (isMultiple) {
        return { urls: data.urls as string[] };
      } else {
        return { url: data.url as string };
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error("Upload failed");
      setError(error);
      throw error;
    } finally {
      setIsPending(false);
    }
  }, []);

  return { mutateAsync, isPending, error };
}
