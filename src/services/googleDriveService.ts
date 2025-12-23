import AsyncStorage from '@react-native-async-storage/async-storage';

const GOOGLE_DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const GOOGLE_DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

interface GoogleDriveService {
  uploadPhotoToDrive: (
    accessToken: string,
    photoUri: string,
    fileName: string,
  ) => Promise<void>;
}

const googleDriveService: GoogleDriveService = {
  /**
   * Upload a photo directly to Google Drive (root folder)
   * Uses multipart upload which works better with React Native
   */
  uploadPhotoToDrive: async (
    accessToken: string,
    photoUri: string,
    fileName: string,
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      try {
        // Use Resumable Upload - Best method for React Native mobile apps
        // This avoids FormData multipart issues and works reliably
        
        // Step 1: Create resumable upload session
        const sessionXhr = new XMLHttpRequest();
        // IMPORTANT: Use /upload/drive/v3/files for uploads, not /drive/v3/files
        const sessionUrl = `${GOOGLE_DRIVE_UPLOAD_BASE}/files?uploadType=resumable`;
        
        sessionXhr.open('POST', sessionUrl, true);
        sessionXhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
        sessionXhr.setRequestHeader('Content-Type', 'application/json; charset=UTF-8');
        
        sessionXhr.onload = () => {
          if (sessionXhr.status === 200 || sessionXhr.status === 201) {
            // Get the upload URL from Location header
            let uploadUrl = sessionXhr.getResponseHeader('Location') || 
                           sessionXhr.getResponseHeader('location') ||
                           sessionXhr.getResponseHeader('LOCATION');
            
            // Try to extract from all headers
            if (!uploadUrl) {
              const allHeaders = sessionXhr.getAllResponseHeaders();
              if (allHeaders) {
                const locationMatch = allHeaders.match(/location:\s*([^\r\n]+)/i);
                if (locationMatch && locationMatch[1]) {
                  uploadUrl = locationMatch[1].trim();
                }
              }
            }
            
            if (!uploadUrl) {
              console.error('Session response headers:', sessionXhr.getAllResponseHeaders());
              console.error('Session response text:', sessionXhr.responseText);
              reject(new Error('No upload location returned from Google Drive. Check console for details.'));
              return;
            }
            
            console.log('Got upload URL, proceeding with file upload...');
            
            // Step 2: Upload the file directly using the file URI
            // For resumable upload PUT, send file URI directly - React Native handles it
            const uploadXhr = new XMLHttpRequest();
            uploadXhr.open('PUT', uploadUrl, true);
            uploadXhr.setRequestHeader('Content-Type', 'image/jpeg');
            uploadXhr.responseType = 'json';
            
            uploadXhr.onload = () => {
              if (uploadXhr.status >= 200 && uploadXhr.status < 300) {
                try {
                  let uploadData = null;
                  if (uploadXhr.response) {
                    uploadData = typeof uploadXhr.response === 'string' 
                      ? JSON.parse(uploadXhr.response) 
                      : uploadXhr.response;
                  } else if (uploadXhr.responseText) {
                    uploadData = JSON.parse(uploadXhr.responseText);
                  }
                  
                  if (uploadData && uploadData.id) {
                    console.log('Photo uploaded successfully:', uploadData.id);
                    console.log('File name:', uploadData.name);
                  } else {
                    console.log('Upload successful (status:', uploadXhr.status + ')');
                  }
                  resolve();
                } catch (e) {
                  // Even if parsing fails, if status is success, upload likely succeeded
                  console.log('Upload likely succeeded (status:', uploadXhr.status + ')');
                  if (uploadXhr.responseText) {
                    console.log('Response text:', uploadXhr.responseText.substring(0, 200));
                  }
                  resolve();
                }
              } else {
                let errorMessage = `Failed to upload file: ${uploadXhr.statusText}`;
                
                try {
                  if (uploadXhr.responseText) {
                    const errorData = JSON.parse(uploadXhr.responseText);
                    if (errorData.error?.message) {
                      errorMessage = errorData.error.message;
                    } else {
                      errorMessage = uploadXhr.responseText.substring(0, 200);
                    }
                  }
                } catch (e) {
                  if (uploadXhr.responseText) {
                    errorMessage = `Upload failed (${uploadXhr.status}): ${uploadXhr.responseText.substring(0, 200)}`;
                  }
                }
                
                reject(new Error(errorMessage));
              }
            };

            uploadXhr.onerror = () => {
              reject(new Error('Network request failed during file upload'));
            };

            uploadXhr.ontimeout = () => {
              reject(new Error('Upload timeout'));
            };

            // Send file URI directly - React Native XMLHttpRequest handles file URIs
            // when sent as an object with uri property
            uploadXhr.send({
              uri: photoUri,
              type: 'image/jpeg',
            } as any);
          } else {
            let errorMessage = `Failed to create upload session: ${sessionXhr.statusText}`;
            
            try {
              if (sessionXhr.responseText) {
                const errorData = JSON.parse(sessionXhr.responseText);
                if (errorData.error?.code === 403 && errorData.error?.message?.includes('Google Drive API')) {
                  errorMessage = 'Google Drive API is not enabled. Please enable it in Google Cloud Console.';
                } else if (errorData.error?.message) {
                  errorMessage = errorData.error.message;
                } else {
                  errorMessage = sessionXhr.responseText.substring(0, 200);
                }
              }
            } catch (e) {
              if (sessionXhr.responseText) {
                errorMessage = `Session creation failed (${sessionXhr.status}): ${sessionXhr.responseText.substring(0, 200)}`;
              }
            }
            
            reject(new Error(errorMessage));
          }
        };

        sessionXhr.onerror = () => {
          reject(new Error('Network request failed during session creation'));
        };

        // Send metadata to create resumable session
        const metadata = {
          name: fileName,
          mimeType: 'image/jpeg',
        };
        sessionXhr.send(JSON.stringify(metadata));
      } catch (error) {
        console.error('Error uploading photo to Drive:', error);
        reject(error);
      }
    });
  },
};

export default googleDriveService;

