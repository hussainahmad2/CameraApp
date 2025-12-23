import auth from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface FirebaseAuthService {
  signInWithEmailAndPassword: (email: string, password: string) => Promise<any>;
  createUserWithEmailAndPassword: (email: string, password: string) => Promise<any>;
  signInWithGoogle: () => Promise<any>;
  signOut: () => Promise<void>;
  getCurrentUser: () => any;
  onAuthStateChanged: (callback: (user: any) => void) => () => void;
}

const firebaseAuthService: FirebaseAuthService = {
  /**
   * Sign in with email and password
   */
  signInWithEmailAndPassword: async (email: string, password: string) => {
    try {
      const userCredential = await auth().signInWithEmailAndPassword(email, password);
      const user = userCredential.user;
      
      // Store user info
      await AsyncStorage.setItem('userInfo', JSON.stringify({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
      }));
      
      // Get Firebase ID token
      const idToken = await user.getIdToken();
      await AsyncStorage.setItem('firebaseIdToken', idToken);
      
      return user;
    } catch (error: any) {
      console.error('Firebase sign in error:', error);
      throw error;
    }
  },

  /**
   * Create a new user with email and password
   */
  createUserWithEmailAndPassword: async (email: string, password: string) => {
    try {
      const userCredential = await auth().createUserWithEmailAndPassword(email, password);
      const user = userCredential.user;
      
      // Store user info
      await AsyncStorage.setItem('userInfo', JSON.stringify({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
      }));
      
      // Get Firebase ID token
      const idToken = await user.getIdToken();
      await AsyncStorage.setItem('firebaseIdToken', idToken);
      
      return user;
    } catch (error: any) {
      console.error('Firebase create user error:', error);
      throw error;
    }
  },

  /**
   * Sign in with Google using Firebase Auth
   */
  signInWithGoogle: async () => {
    try {
      // Check if device supports Google Play
      await GoogleSignin.hasPlayServices();
      
      // Get the user's ID token
      const signInResult = await GoogleSignin.signIn();
      const idToken = signInResult.data?.idToken;
      
      if (!idToken) {
        throw new Error('Failed to get ID token from Google Sign-In');
      }
      
      // Create a Google credential with the token
      const googleCredential = auth.GoogleAuthProvider.credential(idToken);
      
      // Sign in the user with the credential
      const userCredential = await auth().signInWithCredential(googleCredential);
      const user = userCredential.user;
      
      // Get Google access token for Drive API
      const tokens = await GoogleSignin.getTokens();
      
      // Store user info
      await AsyncStorage.setItem('userInfo', JSON.stringify({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
      }));
      
      // Store Firebase ID token
      const firebaseIdToken = await user.getIdToken();
      await AsyncStorage.setItem('firebaseIdToken', firebaseIdToken);
      
      // Store Google access token for Drive API
      if (tokens.accessToken) {
        await AsyncStorage.setItem('accessToken', tokens.accessToken);
      }
      
      const refreshToken = (tokens as any).refreshToken;
      if (refreshToken && typeof refreshToken === 'string') {
        await AsyncStorage.setItem('refreshToken', refreshToken);
      }
      
      return {
        user,
        accessToken: tokens.accessToken,
      };
    } catch (error: any) {
      console.error('Firebase Google sign in error:', error);
      throw error;
    }
  },

  /**
   * Sign out the current user
   */
  signOut: async () => {
    try {
      await auth().signOut();
      await GoogleSignin.signOut();
      await AsyncStorage.multiRemove(['userInfo', 'accessToken', 'refreshToken', 'firebaseIdToken']);
    } catch (error: any) {
      console.error('Firebase sign out error:', error);
      throw error;
    }
  },

  /**
   * Get the current authenticated user
   */
  getCurrentUser: () => {
    return auth().currentUser;
  },

  /**
   * Listen to authentication state changes
   */
  onAuthStateChanged: (callback: (user: any) => void) => {
    return auth().onAuthStateChanged(callback);
  },
};

export default firebaseAuthService;

