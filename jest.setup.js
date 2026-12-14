// Preparação comum a todos os testes do aplicativo.

// AsyncStorage em memória, fornecido pela própria biblioteca para testes.
jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// Ícones: troca a fonte de ícones por um componente simples. O teste não precisa
// desenhar o glifo, só saber qual ícone a tela pediu (testID "icone-<nome>").
jest.mock("@expo/vector-icons", () => {
    const React = require("react");
    const { Text } = require("react-native");

    function Icone({ name }) {
        return React.createElement(Text, { testID: `icone-${name}` });
    }
    Icone.glyphMap = {};

    return { Ionicons: Icone };
});

// Navegação: nos testes de tela não existe NavigationContainer. O
// useFocusEffect vira um useEffect comum ("a tela ganhou foco ao montar").
jest.mock("@react-navigation/native", () => {
    const React = require("react");
    const real = jest.requireActual("@react-navigation/native");

    return { ...real, useFocusEffect: (efeito) => React.useEffect(efeito, [efeito]) };
});

// Seletor de data nativo: vira uma View que repassa as props, para o teste
// poder disparar o evento "change" como se o usuário tivesse escolhido a data.
jest.mock("@react-native-community/datetimepicker", () => {
    const React = require("react");
    const { View } = require("react-native");

    return {
        __esModule: true,
        default: (props) => React.createElement(View, { testID: "seletor-de-data", ...props }),
    };
});

// Vibração: no teste não há motor de vibração. As funções viram mocks que
// resolvem na hora, e os testes podem conferir qual feedback foi pedido.
jest.mock("expo-haptics", () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
    NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
