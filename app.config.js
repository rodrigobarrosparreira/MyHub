// Configuração dinâmica do Expo: parte do app.json e acrescenta o que depende
// de arquivos locais.
//
// google-services.json é a configuração do Firebase para o Android (necessária
// para o push no APK). Ele fica fora do Git; se não existir, o app é gerado
// normalmente, só sem push — e a tela Perfil explica isso.

const { existsSync } = require("node:fs");
const { join } = require("node:path");

const ARQUIVO_DO_FIREBASE = "./google-services.json";

module.exports = ({ config }) => {
    const temFirebase = existsSync(join(__dirname, ARQUIVO_DO_FIREBASE));

    return {
        ...config,
        android: {
            ...config.android,
            ...(temFirebase ? { googleServicesFile: ARQUIVO_DO_FIREBASE } : {}),
        },
    };
};
