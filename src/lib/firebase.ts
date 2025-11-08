// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCtbjRMKFk-gEWoegvCv7Umm7LKX4gLdLQ",
  authDomain: "urban-pulse-f3700.firebaseapp.com",
  projectId: "urban-pulse-f3700",
  storageBucket: "urban-pulse-f3700.firebasestorage.app",
  messagingSenderId: "8592601449",
  appId: "1:8592601449:web:7f51714ec0d4ab3b658df8",
  measurementId: "G-MMY2GPZH42"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app)
export const db = getFirestore(app)