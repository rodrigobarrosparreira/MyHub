// Configuração dos testes do aplicativo (Jest + React Native Testing Library).
//
// O preset `jest-expo` já sabe transformar TypeScript/JSX e simular os módulos
// nativos do Expo. Os testes do backend (server/) não passam por aqui: eles
// usam o executor nativo do Node (`npm run test:server`).

/** @type {import('jest').Config} */
module.exports = {
    preset: "jest-expo",
    setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
    testMatch: ["<rootDir>/src/**/__tests__/**/*.test.{ts,tsx}"],
    transformIgnorePatterns: [
        "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg))",
    ],
    collectCoverageFrom: [
        "src/**/*.{ts,tsx}",
        "!src/**/__tests__/**",
        "!src/types/navigation.ts",
    ],
    coverageReporters: ["text", "text-summary", "lcov"],
    // Abaixo de 70% o comando `npm run test:coverage` falha.
    coverageThreshold: {
        global: {
            statements: 70,
            branches: 70,
            functions: 70,
            lines: 70,
        },
    },
};
