import { render, screen, fireEvent } from "@testing-library/react-native";
import Health from "../Health";

test("<Health /> leva à tela de Treino", async () => {
    const navegacao = { navigate: jest.fn() };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await render(<Health navigation={navegacao as any} route={{ key: "s", name: "Health" } as any} />);

    await fireEvent.press(screen.getByText("Gym Page"));

    expect(navegacao.navigate).toHaveBeenCalledWith("Gym");
});
