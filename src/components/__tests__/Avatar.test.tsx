import { render, screen, fireEvent } from "@testing-library/react-native";
import Avatar from "../Avatar";
import Carregando from "../Carregando";

describe("<Avatar />", () => {
    test("sem foto mostra as iniciais do nome", async () => {
        await render(<Avatar uri={null} nome="Rodrigo Barros" />);

        expect(screen.getByText("RB")).toBeOnTheScreen();
    });

    test("com foto mostra a imagem", async () => {
        await render(<Avatar uri="file:///foto.jpg" nome="Ana" />);

        expect(screen.queryByText("A")).toBeNull();
        expect(screen.getByTestId("avatar-foto").props.source).toEqual({ uri: "file:///foto.jpg" });
    });

    test("se a imagem falhar, volta para as iniciais e avisa quem usa", async () => {
        // Arrange
        const aoFalhar = jest.fn();
        await render(<Avatar uri="file:///sumiu.jpg" nome="Ana Souza" aoFalhar={aoFalhar} />);
        const imagem = screen.getByTestId("avatar-foto");

        // Act
        await fireEvent(imagem, "error");

        // Assert
        expect(aoFalhar).toHaveBeenCalledTimes(1);
        expect(screen.getByText("AS")).toBeOnTheScreen();
    });
});

describe("<Carregando />", () => {
    test("texto padrão e personalizado", async () => {
        await render(<Carregando />);
        expect(screen.getByText("Carregando...")).toBeOnTheScreen();

        await render(<Carregando texto="Buscando dados..." />);
        expect(screen.getByText("Buscando dados...")).toBeOnTheScreen();
    });
});
