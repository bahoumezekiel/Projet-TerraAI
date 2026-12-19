import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { pageDepart, useCompte } from '../services/compte';

export default function RootIndex() {
  const { pret } = useCompte();

  if (!pret) {
    return (
      <View style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#2E5C31',
      }}>
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  return <Redirect href={pageDepart()} />;
}
