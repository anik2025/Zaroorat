/**
 * KotaMitra Discovery Screen
 * Displays a searchable, filterable list of businesses.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, Text, View, FlatList, TextInput, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { apiClient } from '../api/client';

export default function DiscoveryScreen({ navigation }) {
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchBusinesses = useCallback(async (q = '') => {
    setLoading(true);
    try {
      const data = await apiClient.getBusinesses({ q, status: 'approved' });
      setBusinesses(data.businesses);
    } catch (err) {
      Alert.alert('Error', 'Failed to fetch businesses');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBusinesses();
  }, [fetchBusinesses]);

  const renderBusiness = ({ item }) => (
    <View style={styles.card}>
      <Text style={styles.bizName}>{item.name}</Text>
      <Text style={styles.bizCategory}>{item.category}</Text>
      <Text style={styles.bizArea}>{item.area}, {item.city}</Text>
      <TouchableOpacity
        style={styles.detailsButton}
        onPress={() => Alert.alert('Detail', `Navigating to ${item.name}`)}
      >
        <Text style={styles.detailsButtonText}>View Details</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search businesses..."
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => fetchBusinesses(search)}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#2563eb" style={styles.loader} />
      ) : (
        <FlatList
          data={businesses}
          keyExtractor={item => item.id}
          renderItem={renderBusiness}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.empty}>No businesses found.</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc'
  },
  searchContainer: {
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  searchInput: {
    backgroundColor: '#f1f5f9',
    padding: 12,
    borderRadius: 8,
    fontSize: 16
  },
  listContent: {
    padding: 16
  },
  card: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2
  },
  bizName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a'
  },
  bizCategory: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 4
  },
  bizArea: {
    fontSize: 14,
    color: '#475569',
    marginTop: 4
  },
  detailsButton: {
    marginTop: 12,
    backgroundColor: '#eff6ff',
    padding: 8,
    borderRadius: 6,
    alignItems: 'center'
  },
  detailsButtonText: {
    color: '#2563eb',
    fontWeight: '600'
  },
  loader: {
    marginTop: 32
  },
  empty: {
    textAlign: 'center',
    marginTop: 32,
    color: '#64748b'
  }
});
