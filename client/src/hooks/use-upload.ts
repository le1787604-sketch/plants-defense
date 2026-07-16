import { useState, useCallback } from "react";

export function useUploadFile() {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [progress, setProgress] = useState(0);

  const mutateAsync = useCallback(async (files: File | File[]): Promise<{ url?: string; urls?: string[] }> => {
    setIsPending(true);
    setError(null);
    setProgress(0);
    return new Promise((resolve, reject) => {
      try {
        const formData = new FormData();
        const fileArray = Array.isArray(files) ? files : [files];
        const isMultiple = fileArray.length > 1;
        
        if (isMultiple) {
          fileArray.forEach(f => formData.append("files", f));
        } else {
          formData.append("file", fileArray[0]);
        }

        const endpoint = isMultiple ? "/api/upload-multiple" : "/api/upload";
        const xhr = new XMLHttpRequest();
        xhr.open("POST", endpoint, true);
        xhr.withCredentials = true;

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = Math.round((event.loaded / event.total) * 100);
            setProgress(percentComplete);
          }
        };

        xhr.onload = () => {
          setIsPending(false);
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const data = JSON.parse(xhr.responseText);
              if (isMultiple) {
                resolve({ urls: data.urls as string[] });
              } else {
                resolve({ url: data.url as string });
              }
            } catch (e) {
              reject(new Error("Invalid response format"));
            }
          } else {
            let errMessage = "Upload failed";
            try {
              const errData = JSON.parse(xhr.responseText);
              if (errData.message) errMessage = errData.message;
            } catch (e) {}
            reject(new Error(errMessage));
          }
        };

        xhr.onerror = () => {
          setIsPending(false);
          reject(new Error("Network error occurred during upload"));
        };

        xhr.send(formData);
      } catch (err: any) {
        setIsPending(false);
        reject(err);
      }
    });
  }, []);

  return { mutateAsync, isPending, error, progress };
}
