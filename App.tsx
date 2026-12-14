// Precisa ser o primeiro import do app (inicializa o gesture handler).
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import Home from './src/screens/Home';
import Health from './src/screens/Health';
import Gym from './src/screens/Gym';
import Exercise from './src/screens/Exercise';
import Reminders from './src/screens/Reminders';
import Holidays from './src/screens/Holidays';
import Profile from './src/screens/Profile';
import Finances from './src/screens/Finances';
import FinanceHistory from './src/screens/FinanceHistory';

import RadialMenu, { RadialMenuItem } from './src/components/RadialMenu';
import Avatar from './src/components/Avatar';
import { navigationRef, navigate } from './src/navigation/navigationRef';
import { RootStackParamList } from './src/types/navigation';
import { EstadoGlobal, usePerfil } from './src/state';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  // Os provedores ficam por fora da navegação para o estado global valer
  // também para o menu circular, que é desenhado fora do NavigationContainer.
  return (
    <EstadoGlobal>
      <GestureHandlerRootView style={styles.root}>
        <NavigationContainer ref={navigationRef}>
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{
              headerStyle: { backgroundColor: '#F8FAFC' },
              headerTintColor: '#0F172A',
              headerTitleAlign: 'center',
            }}
          >
            <Stack.Screen name="Home" component={Home} options={{ title: 'Início' }} />
            <Stack.Screen name="Health" component={Health} options={{ title: 'Saúde / Fitness' }} />
            <Stack.Screen name="Gym" component={Gym} options={{ title: 'Treino' }} />
            <Stack.Screen name="Reminders" component={Reminders} options={{ title: 'Lembretes' }} />
            <Stack.Screen
              name="Holidays"
              component={Holidays}
              options={{ title: 'Feriados nacionais' }}
            />
            <Stack.Screen name="Profile" component={Profile} options={{ title: 'Perfil' }} />
            <Stack.Screen name="Finances" component={Finances} options={{ title: 'Finanças' }} />
            <Stack.Screen
              name="FinanceHistory"
              component={FinanceHistory}
              options={{ title: 'Comparar meses' }}
            />
            <Stack.Screen
              name="Exercise"
              component={Exercise}
              options={({ route }) => ({ title: route.params.nome })}
            />
          </Stack.Navigator>
        </NavigationContainer>

        <MenuDoApp />
      </GestureHandlerRootView>
    </EstadoGlobal>
  );
}

/**
 * Menu circular do app.
 *
 * Está em um componente separado porque lê o perfil do estado global: o botão
 * que abre o menu mostra a foto escolhida na câmera/galeria, em qualquer tela.
 */
function MenuDoApp() {
  const { perfil } = usePerfil();

  const menuItems: RadialMenuItem[] = [
    {
      id: 'home',
      name: 'Início',
      icon: 'home-outline',
      onPress: () => navigate('Home'),
    },
    {
      id: 'health',
      name: 'Saúde',
      icon: 'heart-outline',
      onPress: () => navigate('Health'),
    },
    {
      id: 'gym',
      name: 'Treino',
      icon: 'barbell-outline',
      onPress: () => navigate('Gym'),
    },
    {
      id: 'finances',
      name: 'Finanças',
      icon: 'wallet-outline',
      onPress: () => navigate('Finances'),
    },
    {
      id: 'reminders',
      name: 'Lembretes',
      icon: 'alarm-outline',
      onPress: () => navigate('Reminders'),
    },
    {
      id: 'holidays',
      name: 'Feriados',
      icon: 'calendar-outline',
      onPress: () => navigate('Holidays'),
    },
    {
      id: 'profile',
      name: 'Perfil',
      icon: 'person-outline',
      onPress: () => navigate('Profile'),
    },
  ];

  return (
    <RadialMenu
      items={menuItems}
      botaoFechado={
        perfil.fotoUri === null ? undefined : (
          <Avatar uri={perfil.fotoUri} nome={perfil.nome} tamanho={48} />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
