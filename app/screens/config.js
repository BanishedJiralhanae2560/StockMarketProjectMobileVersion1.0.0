// config.js
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

// For Firebase JS SDK v7.20.0 and later, measurementId is optional

const firebaseConfig = {

  apiKey: "AIzaSyC95VISo-J__81sVwcYVU8so4wmcp_gUBo",

  authDomain: "studyproject-77bbc.firebaseapp.com",

  databaseURL: "https://studyproject-77bbc-default-rtdb.firebaseio.com",

  projectId: "studyproject-77bbc",

  storageBucket: "studyproject-77bbc.firebasestorage.app",

  messagingSenderId: "623319828388",

  appId: "1:623319828388:web:3c0f2ffc3b5906dcbf6331",

  measurementId: "G-TJG36SRS7X"

};


// Initialize Firebase
const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const auth = getAuth(app);
export { app, auth, database }; // Make sure to export 'app'

