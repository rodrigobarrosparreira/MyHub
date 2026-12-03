// Análise estática (lint) do projeto — ESLint 9, configuração "flat".
//
// Base: eslint-config-expo, a configuração oficial do Expo (regras de
// JavaScript/TypeScript, React e React Hooks, resolução de imports). Por cima
// dela, algumas regras do projeto, comentadas abaixo.

const { defineConfig, globalIgnores } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const globals = require("globals");

module.exports = defineConfig([
    globalIgnores(["node_modules/", ".expo/", "dist/", "coverage/", "android/", "ios/"]),

    expoConfig,

    {
        rules: {
            // Comparações sempre com === / !== (evita coerção de tipos).
            eqeqeq: ["error", "always"],
            // Nada de eval / new Function: execução de texto como código.
            "no-eval": "error",
            "no-implied-eval": "error",
            "no-new-func": "error",
            // console.log esquecido no app vaza informação no log do aparelho.
            "no-console": ["warn", { allow: ["warn", "error"] }],
            // Dependências dos hooks completas: evita efeitos com valores velhos.
            "react-hooks/exhaustive-deps": "error",
            "prefer-const": "error",
        },
    },

    // Regras que dependem do plugin de TypeScript (só em .ts/.tsx).
    {
        files: ["**/*.ts", "**/*.tsx"],
        rules: {
            // Variável declarada e não usada costuma ser resto de refatoração.
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
            // `any` desliga a checagem de tipos; se for preciso, que seja explícito.
            "@typescript-eslint/no-explicit-any": "warn",
        },
    },

    {
        files: ["**/*.js"],
        rules: {
            "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
        },
    },

    // Backend (Node.js puro, ESM): pode usar console para o log do servidor.
    {
        files: ["server/**/*.js"],
        languageOptions: {
            sourceType: "module",
            globals: { ...globals.node },
        },
        rules: {
            "no-console": "off",
            // `import()` dinâmico com top-level await em server/index.js.
            "import/no-unresolved": ["error", { ignore: ["^node:"] }],
        },
    },

    // Arquivos de configuração e de teste.
    {
        files: ["*.config.js", "jest.setup.js", "**/__tests__/**"],
        languageOptions: {
            globals: { ...globals.node, ...globals.jest },
        },
        rules: {
            "no-console": "off",
            "react/display-name": "off",
            // Nos testes, jest.mock precisa vir antes dos imports e às vezes
            // o módulo é carregado com require dentro de jest.isolateModules.
            "import/first": "off",
            "@typescript-eslint/no-require-imports": "off",
        },
    },
]);
