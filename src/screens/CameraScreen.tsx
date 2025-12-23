import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
} from 'react-native';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import googleDriveService from '../services/googleDriveService';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { useNavigation } from '@react-navigation/native';

const CameraScreen: React.FC = () => {
  const camera = useRef<Camera>(null);
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const navigation = useNavigation();

  useEffect(() => {
    loadAccessToken();
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const loadAccessToken = async () => {
    try {
      const token = await AsyncStorage.getItem('accessToken');
      if (token) {
        setAccessToken(token);
      } else {
        // Try to get fresh token
        const tokens = await GoogleSignin.getTokens();
        if (tokens.accessToken) {
          setAccessToken(tokens.accessToken);
          await AsyncStorage.setItem('accessToken', tokens.accessToken);
        }
      }
    } catch (error) {
      console.error('Error loading access token:', error);
    }
  };

  const capturePhoto = async () => {
    if (!camera.current || !device || isCapturing) return;

    try {
      setIsCapturing(true);
      const photo = await camera.current.takePhoto({
        flash: 'off',
        enableShutterSound: true,
      });

      if (photo?.path) {
        const photoUri = Platform.OS === 'ios' ? `file://${photo.path}` : `file://${photo.path}`;
        setCapturedPhoto(photoUri);
      }
    } catch (error) {
      console.error('Error capturing photo:', error);
      Alert.alert('Error', 'Failed to capture photo');
    } finally {
      setIsCapturing(false);
    }
  };

  const savePhotoToDrive = async () => {
    if (!capturedPhoto || !accessToken) {
      Alert.alert('Error', 'Missing photo or access token');
      return;
    }

    try {
      setIsUploading(true);

      // Generate filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `DermScope_${timestamp}.jpg`;

      // Upload photo directly to Drive
      await googleDriveService.uploadPhotoToDrive(
        accessToken,
        capturedPhoto,
        fileName,
      );

      Alert.alert('Success', 'Photo saved to Google Drive!', [
        {
          text: 'OK',
          onPress: () => {
            setCapturedPhoto(null);
          },
        },
      ]);
    } catch (error: any) {
      console.error('Error saving to Drive:', error);
      
      // If token expired, try to refresh
      if (error.message?.includes('401') || error.message?.includes('invalid_token')) {
        try {
          const tokens = await GoogleSignin.getTokens();
          if (tokens.accessToken) {
            setAccessToken(tokens.accessToken);
            await AsyncStorage.setItem('accessToken', tokens.accessToken);
            // Retry upload
            await savePhotoToDrive();
            return;
          }
        } catch (refreshError) {
          console.error('Error refreshing token:', refreshError);
        }
      }

      // Check if it's a Drive API not enabled error
      let errorMessage = error.message || 'Unknown error';
      if (error.message?.includes('Google Drive API is not enabled') || 
          error.message?.includes('Google Drive API has not been used')) {
        errorMessage = 'Google Drive API is not enabled.\n\n' +
          'Please enable it in Google Cloud Console:\n' +
          'https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=328955419857\n\n' +
          'See ENABLE_DRIVE_API.md for detailed instructions.';
      }

      Alert.alert('Error', `Failed to save photo: ${errorMessage}`);
    } finally {
      setIsUploading(false);
    }
  };

  const retakePhoto = () => {
    setCapturedPhoto(null);
  };

  const handleSignOut = async () => {
    try {
      await GoogleSignin.signOut();
      await AsyncStorage.removeItem('accessToken');
      await AsyncStorage.removeItem('userInfo');
      await AsyncStorage.removeItem('refreshToken');
      // Navigate back to welcome screen
      (navigation as any).navigate('Welcome');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };


  if (!hasPermission) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>Camera permission is required</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (capturedPhoto) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: capturedPhoto }} style={styles.preview} />
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.button, styles.retakeButton]}
            onPress={retakePhoto}
            disabled={isUploading}
          >
            <Text style={styles.buttonText}>Retake</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.saveButton]}
            onPress={savePhotoToDrive}
            disabled={isUploading}
          >
            {isUploading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Save to Drive</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!device) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>No camera device found</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Camera
        ref={camera}
        style={styles.camera}
        device={device}
        isActive={hasPermission}
        photo={true}
      />
      <View style={styles.controls}>
        <TouchableOpacity
          style={styles.captureButton}
          onPress={capturePhoto}
          disabled={isCapturing}
        >
          {isCapturing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View style={styles.captureButtonInner} />
          )}
        </TouchableOpacity>
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  controls: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  preview: {
    flex: 1,
    width: '100%',
  },
  buttonContainer: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
  },
  button: {
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 8,
    minWidth: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retakeButton: {
    backgroundColor: '#666',
  },
  saveButton: {
    backgroundColor: '#4285F4',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  message: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 20,
  },
  signOutButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  signOutText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});

export default CameraScreen;

