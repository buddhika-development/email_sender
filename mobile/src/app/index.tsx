import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountSheet } from '@/components/account-sheet';
import { Icon } from '@/components/icon';
import { SortingNotice } from '@/components/sorting-notice';
import { ThreadRow, ThreadSkeleton } from '@/components/thread-row';
import { Alert, AppText, Avatar, Button, EmptyState } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import { useAuth } from '@/lib/auth-context';
import { initials } from '@/lib/format';
import { useSorting } from '@/lib/sorting';
import { useThreads } from '@/lib/use-threads';

export default function InboxScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [account, setAccount] = useState(false);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  const { threads, sortingEnabled, nextPage, loading, refreshing, loadingMore, error, load, refresh, retry, loadMore } =
    useThreads(query);
  const sorting = useSorting();
  const { observe, attempt } = sorting;

  // only the inbox is sorted; search results just show the labels they already have
  useEffect(() => {
    if (sortingEnabled !== null) observe(threads, sortingEnabled, !query);
  }, [threads, sortingEnabled, query, attempt, observe]);

  // also runs when coming back from a conversation, which looks for new mail
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function clearSearch() {
    setInput('');
    setQuery('');
  }

  function cancelSearch() {
    clearSearch();
    setSearching(false);
    search.current?.blur();
    Keyboard.dismiss();
  }

  if (!user) return null;

  function empty() {
    if (loading) return <ThreadSkeleton />;
    if (error) {
      return (
        <EmptyState
          icon="alert"
          danger
          title="Could not load your mail"
          message={error}
          action={{ label: 'Try again', icon: 'undo', onPress: retry }}
        />
      );
    }
    return (
      <EmptyState
        icon="search"
        title="No messages found"
        message={query ? `Nothing matches “${query}”.` : 'Your inbox is empty.'}
        action={query ? { label: 'Clear search', icon: 'x', onPress: cancelSearch } : undefined}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View style={styles.titleRow}>
          <AppText variant="largeTitle">{query ? 'Search results' : 'Inbox'}</AppText>
          <Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={() => setAccount(true)}>
            <Avatar initials={initials(user.name || user.email)} size={44} />
          </Pressable>
        </View>
        <View style={styles.searchRow}>
          <View style={[styles.searchField, { backgroundColor: theme.subtle }]}>
            <Icon name="search" color={theme.muted} />
            <TextInput
              ref={search}
              value={input}
              onChangeText={(value) => {
                setInput(value);
                if (!value) setQuery('');
              }}
              onFocus={() => setSearching(true)}
              onSubmitEditing={() => setQuery(input.trim())}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Search your inbox"
              placeholderTextColor={theme.muted}
              accessibilityLabel="Search your inbox"
              style={[styles.searchInput, { color: theme.text }]}
            />
            {input !== '' && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12} onPress={clearSearch}>
                <Icon name="x" color={theme.muted} />
              </Pressable>
            )}
          </View>
          {(searching || query !== '') && (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={cancelSearch}>
              <AppText variant="subheadMedium" color={theme.accent}>
                Cancel
              </AppText>
            </Pressable>
          )}
        </View>
      </View>

      {!query && <SortingNotice progress={sorting.progress} error={sorting.error} onRetry={sorting.retry} />}

      <FlatList
        data={threads}
        keyExtractor={(thread) => thread.id}
        renderItem={({ item }) => {
          const arrived = sorting.labels.get(item.id);
          // a label for an older message no longer counts
          const known = arrived?.last_message_id === item.last_message_id ? arrived : item.label;
          const label = sorting.enabled ? known : null;
          return (
            <ThreadRow
              thread={item}
              label={label}
              waiting={!label && !query && sorting.pending.has(item.id)}
              onPress={() => router.push({ pathname: '/thread/[id]', params: { id: item.id } })}
            />
          );
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.muted} />}
        // after a failure, wait for the user instead of asking again and again
        onEndReached={() => !error && void loadMore()}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          error && threads.length > 0 ? (
            <View style={styles.pad}>
              <Alert>{error}</Alert>
            </View>
          ) : undefined
        }
        ListEmptyComponent={empty()}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.pad} color={theme.muted} />
          ) : nextPage && threads.length > 0 ? (
            <View style={styles.pad}>
              <Button kind="secondary" label="Load more" onPress={loadMore} height={44} />
            </View>
          ) : undefined
        }
      />

      {!searching && !query && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/compose')}
          style={({ pressed }) => [
            styles.compose,
            { backgroundColor: theme.primary, bottom: insets.bottom + 16 },
            pressed && styles.pressed,
          ]}>
          <Icon name="pencil" color={theme.onPrimary} />
          <AppText variant="subheadMedium" color={theme.onPrimary}>
            New email
          </AppText>
        </Pressable>
      )}

      <AccountSheet
        user={user}
        visible={account}
        onClose={() => setAccount(false)}
        onSettings={() => {
          setAccount(false);
          router.push('/settings');
        }}
        onSignOut={() => {
          setAccount(false);
          void signOut();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, gap: 12, borderBottomWidth: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  searchField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderRadius: 12, paddingHorizontal: 12 },
  searchInput: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 8 },
  // room for the "New email" button below the last conversation
  list: { flexGrow: 1, paddingBottom: 96 },
  compose: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 22,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
  },
  pressed: { opacity: 0.8 },
  pad: { padding: 12 },
});
