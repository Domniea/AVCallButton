import { ExpoConfig, ConfigContext } from "expo/config";

export default function ({ config }: ConfigContext): ExpoConfig {
  const isProd = process.env.APP_ENV === "production";

  return {
    ...config,

    name: isProd ? "AV Call Button" : "AV Call Button (Dev)",

    slug: "avcallbutton",
    scheme: "avcallbutton",

    version: "1.0.0",
    orientation: "portrait",

    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    newArchEnabled: true,

    plugins: [
      "expo-font",
      "@react-native-community/datetimepicker",
      [
        "expo-notifications",
        {
          color: "#ffffff",
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission:
            "Allow AV Call Button to access your photos for profile pictures and room documents.",
          cameraPermission:
            "Allow AV Call Button to use the camera for room documents.",
        },
      ],
      "./plugins/withXcode27PodDeploymentTarget",
    ],

    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#12151A",
    },

    ios: {
      bundleIdentifier: "com.domniea.avcallbutton",
      supportsTablet: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSPhotoLibraryUsageDescription:
          "Allow AV Call Button to access your photos for profile pictures and room documents.",
        NSCameraUsageDescription:
          "Allow AV Call Button to use the camera for room documents.",
        NSMicrophoneUsageDescription:
          "Allow AV Call Button to use the microphone when recording video.",
      },
    },

    android: {
      package: "com.domniea.avcallbutton",
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#12151A",
      },
      // @ts-expect-error ExpoConfig typings lag this runtime Android option
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
    },

    web: {
      favicon: "./assets/favicon.png",
    },

    extra: {
      APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
      API_URL: process.env.EXPO_PUBLIC_API_URL,
      APP_URL:
        process.env.EXPO_PUBLIC_APP_URL ??
        "https://av-call-button-web.vercel.app",
      eas: {
        projectId:
          process.env.EXPO_PUBLIC_PROJECT_ID ??
          "e9508cb9-cf8f-4576-b40b-4c7ade333434",
      },
    },
  };
}

