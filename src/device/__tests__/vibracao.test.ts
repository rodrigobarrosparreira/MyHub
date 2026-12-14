import * as Haptics from "expo-haptics";
import { Alert } from "react-native";
import { vibrar } from "../vibracao";
import { alertar } from "../../components/alerta";

// Feedback tátil: cada tipo usa a vibração certa, e falhas não quebram nada.

beforeEach(() => jest.clearAllMocks());

test("cada tipo de vibração chama a função certa do expo-haptics", () => {
    vibrar("leve");
    vibrar("selecao");
    vibrar("sucesso");
    vibrar("aviso");
    vibrar("erro");

    expect(Haptics.impactAsync).toHaveBeenCalledWith("light");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([["success"], ["warning"], ["error"]]);
});

test("aparelho sem vibração não lança erro", () => {
    jest.mocked(Haptics.selectionAsync).mockRejectedValueOnce(new Error("sem motor"));
    jest.mocked(Haptics.impactAsync).mockImplementationOnce(() => {
        throw new Error("módulo ausente");
    });

    expect(() => vibrar("selecao")).not.toThrow();
    expect(() => vibrar("leve")).not.toThrow();
});

test("alertar: erro vibra como erro; confirmação vibra como aviso", () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const botoes = [{ text: "Apagar" }];

    alertar("Atenção", "Falta o nome.");
    alertar("Apagar", "Tem certeza?", botoes);

    expect(alerta).toHaveBeenNthCalledWith(1, "Atenção", "Falta o nome.");
    expect(alerta).toHaveBeenNthCalledWith(2, "Apagar", "Tem certeza?", botoes);
    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([["error"], ["warning"]]);
});
