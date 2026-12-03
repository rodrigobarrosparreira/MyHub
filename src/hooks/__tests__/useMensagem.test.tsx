import { act, renderHook } from "@testing-library/react-native";
import { useMensagem } from "../useMensagem";

describe("useMensagem", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test("mostra a mensagem e some depois da duração", async () => {
        const { result } = await renderHook(() => useMensagem(1000));

        expect(result.current.mensagem).toBeNull();

        await act(async () => result.current.mostrar("Salvo!"));
        expect(result.current.mensagem).toBe("Salvo!");

        await act(async () => {
            jest.advanceTimersByTime(1000);
        });
        expect(result.current.mensagem).toBeNull();
    });

    test("uma mensagem nova reinicia o relógio", async () => {
        const { result } = await renderHook(() => useMensagem(1000));

        await act(async () => result.current.mostrar("Primeira"));
        await act(async () => {
            jest.advanceTimersByTime(800);
        });
        await act(async () => result.current.mostrar("Segunda"));
        await act(async () => {
            jest.advanceTimersByTime(800);
        });

        expect(result.current.mensagem).toBe("Segunda");
    });

    test("desmontar cancela o relógio pendente", async () => {
        const { result, unmount } = await renderHook(() => useMensagem(1000));

        const cancelar = jest.spyOn(global, "clearTimeout");

        await act(async () => result.current.mostrar("Tchau"));
        cancelar.mockClear();
        await unmount();

        expect(cancelar).toHaveBeenCalledTimes(1);
    });
});
