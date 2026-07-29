import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import { Auth, getAuth } from "firebase/auth";
import { Firestore, getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
};

const requiredFirebaseVariables = {
  NEXT_PUBLIC_FIREBASE_API_KEY: firebaseConfig.apiKey,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: firebaseConfig.authDomain,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: firebaseConfig.projectId,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:
    firebaseConfig.messagingSenderId,
  NEXT_PUBLIC_FIREBASE_APP_ID: firebaseConfig.appId,
};

const missingFirebaseVariables = Object.entries(requiredFirebaseVariables)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missingFirebaseVariables.length > 0) {
  throw new Error(
    [
      "Configuração do Firebase incompleta.",
      `Variáveis ausentes: ${missingFirebaseVariables.join(", ")}.`,
      "Crie ou corrija o arquivo .env.local na raiz do projeto e reinicie o servidor.",
    ].join(" "),
  );
}

if (!firebaseConfig.apiKey?.startsWith("AIza")) {
  throw new Error(
    "NEXT_PUBLIC_FIREBASE_API_KEY inválida. Copie a apiKey correta nas configurações do aplicativo Web no Firebase.",
  );
}

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

const auth: Auth = getAuth(app);
const db: Firestore = getFirestore(app);

export { app, auth, db };