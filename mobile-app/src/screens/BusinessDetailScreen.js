/**
 * KotaMitra Business Detail & Catalog Screen
 * Displays business info, catalog items with live stock, and order creation.
 */

import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, FlatList, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { apiClient } from '../api/client';

export default function BusinessDetailScreen({ business, onBack, onOrderSuccess }) {
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState({});

  useEffect(() => {
    async function loadCatalog() {
      try {
        const data = await apiClient.getBusinessCatalog(business.id);
        setCatalog(data.items || []);
      } catch (err) {
        Alert.alert('Notice', 'No catalog items found or error loading items.');
      } finally {
        setLoading(false);
      }
    }
    loadCatalog();
  }, [business.id]);

  const addToCart = (item) => {
    const currentQty = cart[item.id]?.quantity || 0;
    if (item.trackStock && currentQty >= item.stockQuantity) {
      Alert.alert('Out of Stock', `Only ${item.stockQuantity} available.`);
      return;
    }
    setCart({
      ...cart,
      [item.id]: {
        name: item.name,
        price: item.price,
        quantity: currentQty + 1
      }
    });
  };

  const handlePlaceOrder = async () => {
    const orderItems = Object.values(cart);
    if (orderItems.length === 0) {
      Alert.alert('Cart Empty', 'Please select at least one item.');
      return;
    }

    try {
      const payload = {
        businessId: business.id,
        items: orderItems,
        customerName: 'Mobile Customer',
        customerPhone: '9000000000',
        deliveryAddress: 'Mobile Delivery Address'
      };
      const res = await apiClient.createOrder(payload);
      Alert.alert('Order Placed!', `Your order ID is: ${res.order.id.slice(0, 8)}`);
      setCart({});
      if (onOrderSuccess) onOrderSuccess(res.order);
    } catch (err) {
      Alert.alert('Order Failed', err.message);
    }
  };

  const renderItem = ({ item }) => {
    const qty = cart[item.id]?.quantity || 0;
    return (
      <View style={styles.itemCard}>
        <View style={styles.itemInfo}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemPrice}>₹{item.price}</Text>
          {item.trackStock ? (
            <Text style={[styles.stockText, item.stockQuantity === 0 && styles.outOfStock]}>
              {item.stockQuantity > 0 ? `Stock: ${item.stockQuantity}` : 'Out of Stock'}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity
          style={[styles.addButton, (item.trackStock && item.stockQuantity === 0) && styles.disabledButton]}
          onPress={() => addToCart(item)}
          disabled={item.trackStock && item.stockQuantity === 0}
        >
          <Text style={styles.addButtonText}>{qty > 0 ? `Add (${qty})` : 'Add'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.backButton} onPress={onBack}>
        <Text style={styles.backButtonText}>← Back to Businesses</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.bizName}>{business.name}</Text>
        <Text style={styles.bizCategory}>{business.category} • {business.area || business.city}</Text>
        <Text style={styles.bizAddress}>{business.address}</Text>
      </View>

      <Text style={styles.sectionTitle}>Product Catalog</Text>

      {loading ? (
        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={catalog}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          ListEmptyComponent={<Text style={styles.emptyText}>No catalog items available.</Text>}
        />
      )}

      {Object.keys(cart).length > 0 ? (
        <View style={styles.checkoutBar}>
          <Text style={styles.cartTotal}>
            Total: ₹{Object.values(cart).reduce((sum, i) => sum + i.price * i.quantity, 0)}
          </Text>
          <TouchableOpacity style={styles.orderButton} onPress={handlePlaceOrder}>
            <Text style={styles.orderButtonText}>Place Order</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 16
  },
  backButton: {
    paddingVertical: 8,
    marginBottom: 8
  },
  backButtonText: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 15
  },
  header: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    elevation: 2
  },
  bizName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0f172a'
  },
  bizCategory: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 4
  },
  bizAddress: {
    fontSize: 14,
    color: '#475569',
    marginTop: 4
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 12
  },
  itemCard: {
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 10,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 1
  },
  itemInfo: {
    flex: 1
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b'
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: '700',
    color: '#16a34a',
    marginTop: 2
  },
  stockText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  outOfStock: {
    color: '#dc2626',
    fontWeight: '600'
  },
  addButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6
  },
  disabledButton: {
    backgroundColor: '#cbd5e1'
  },
  addButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 14
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748b',
    marginTop: 20
  },
  checkoutBar: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    elevation: 4
  },
  cartTotal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a'
  },
  orderButton: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8
  },
  orderButtonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16
  }
});
