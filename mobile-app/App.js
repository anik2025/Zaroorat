import React, { useState } from 'react';
import { StyleSheet, View, SafeAreaView, StatusBar, TouchableOpacity, Text } from 'react-native';
import AuthScreen from './src/screens/AuthScreen';
import DiscoveryScreen from './src/screens/DiscoveryScreen';
import BusinessDetailScreen from './src/screens/BusinessDetailScreen';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState('discovery'); // 'discovery', 'auth', or 'detail'
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [session, setSession] = useState(null);

  const handleSelectBusiness = (business) => {
    setSelectedBusiness(business);
    setCurrentScreen('detail');
  };

  const renderContent = () => {
    switch (currentScreen) {
      case 'discovery':
        return <DiscoveryScreen onSelectBusiness={handleSelectBusiness} />;
      case 'detail':
        return (
          <BusinessDetailScreen
            business={selectedBusiness}
            onBack={() => {
              setSelectedBusiness(null);
              setCurrentScreen('discovery');
            }}
            onOrderSuccess={(order) => {
              // Redirect to discovery or handle as needed
              setSelectedBusiness(null);
              setCurrentScreen('discovery');
            }}
          />
        );
      case 'auth':
      default:
        return (
          <AuthScreen
            onLoginSuccess={(authData) => {
              setSession(authData);
              setCurrentScreen('discovery');
            }}
          />
        );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>KotaMitra</Text>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => {
            if (currentScreen === 'auth') {
              setCurrentScreen('discovery');
            } else {
              setCurrentScreen(currentScreen === 'discovery' ? 'auth' : 'discovery');
            }
          }}
        >
          <Text style={styles.headerButtonText}>
            {session ? 'Account' : (currentScreen === 'auth' ? 'Back' : 'Login')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {renderContent()}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff'
  },
  header: {
    height: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#ffffff'
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a'
  },
  headerButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#eff6ff',
    borderRadius: 6
  },
  headerButtonText: {
    color: '#2563eb',
    fontWeight: '600'
  },
  content: {
    flex: 1
  }
});
