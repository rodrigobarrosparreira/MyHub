import { navigate, navigationRef } from "../navigationRef";

describe("navigate (usado pelo menu circular, fora das telas)", () => {
    afterEach(() => jest.restoreAllMocks());

    test("não faz nada enquanto a navegação não está pronta", () => {
        jest.spyOn(navigationRef, "isReady").mockReturnValue(false);
        const navegar = jest.spyOn(navigationRef, "navigate").mockImplementation(() => {});

        navigate("Home");

        expect(navegar).not.toHaveBeenCalled();
    });

    test("navega quando está pronta", () => {
        jest.spyOn(navigationRef, "isReady").mockReturnValue(true);
        const navegar = jest.spyOn(navigationRef, "navigate").mockImplementation(() => {});

        navigate("Exercise", { id: "1", nome: "Supino" });

        expect(navegar).toHaveBeenCalledWith("Exercise", { id: "1", nome: "Supino" });
    });
});
