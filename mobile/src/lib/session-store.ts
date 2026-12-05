import * as SecureStore from 'expo-secure-store';

// The sign-in token is kept in the phone's keychain, never in plain storage.
const KEY = 'session-token';

export const readToken = () => SecureStore.getItemAsync(KEY);
export const saveToken = (token: string) => SecureStore.setItemAsync(KEY, token);
export const deleteToken = () => SecureStore.deleteItemAsync(KEY);
