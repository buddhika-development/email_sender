import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountSheet } from '@/components/account-sheet';
import { FilterSheet } from '@/components/filter-sheet';
import { DefaultNote, FilterChips, FindingCard, FindingStrip, NothingFound } from '@/components/finding';
import { FolderSheet } from '@/components/folder-sheet';
import { Icon } from '@/components/icon';
import { SortingNotice } from '@/components/sorting-notice';
import { ThreadRow, ThreadSkeleton } from '@/components/thread-row';
import { Alert, AppText, Avatar, Button, EmptyState } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import { useAuth } from '@/lib/auth-context';
import { folderOf, type Folder } from '@/lib/folders';
import { initials } from '@/lib/format';
import { describe, matches, useInboxFilter } from '@/lib/inbox-filter';
import { useSorting } from '@/lib/sorting';
import { useThreads } from '@/lib/use-threads';

export default function InboxScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const [folder, setFolder] = useState<Folder>('inbox');
  const [choosing, setChoosing] = useState(false);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [account, setAccount] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  const { threads, sortingEnabled, nextPage, loading, refreshing, loadingMore, error, load, refresh, retry, loadMore } =
    useThreads(folder, query);
  const sorting = useSorting();
  const { observe, attempt } = sorting;
  const inbox = useInboxFilter();
  const { reload: reloadFilter } = inbox;
  const here = folderOf(folder);
  // sorting, labels and the filter belong to the inbox
  const inInbox = folder === 'inbox';
  const active = inInbox && inbox.active;
  // only the inbox waits for the saved view
  const ready = inbox.ready || !inInbox;

  // only the inbox is sorted; search results just show the labels they already have,
  // unless a filter needs them to be sorted
  useEffect(() => {
    if (inInbox && sortingEnabled !== null && inbox.ready) observe(threads, sortingEnabled, !query || active);
  }, [inInbox, threads, sortingEnabled, query, active, inbox.ready, attempt, observe]);

  // also runs when coming back from a conversation, which looks for new mail
  // and for changes made in Settings
  useFocusEffect(
    useCallback(() => {
      void load();
      void reloadFilter();
    }, [load, reloadFilter]),
  );

  // the label a row shows: the one that just arrived, unless a newer message made it out of date
  const labelOf = useCallback(
    (thread: (typeof threads)[number]) => {
      const arrived = sorting.labels.get(thread.id);
      const label = arrived?.last_message_id === thread.last_message_id ? arrived : thread.label;
      return inInbox && sorting.enabled ? label : null;
    },
    [inInbox, sorting.labels, sorting.enabled],
  );

  const visible = active ? threads.filter((thread) => matches(labelOf(thread), inbox.filter)) : threads;
  const checked = threads.filter((thread) => labelOf(thread)).length;
  // every listed conversation has been looked at and none is waiting for the AI
  const settled = sorting.seen === threads.length && sorting.pending.size === 0 && sorting.progress === null;
  // a filter looks at one more page while it has too few matches and has not looked far enough
  const wantMore =
    active &&
    !!nextPage &&
    !loading &&
    !loadingMore &&
    !error &&
    !sorting.error &&
    settled &&
    visible.length < inbox.scan.enough &&
    threads.length < inbox.scan.limit;
  const finding = active && !error && !sorting.error && (loading || loadingMore || !settled || wantMore);
  const name = describe(inbox.filter, inbox.options);

  useEffect(() => {
    if (!wantMore) return;
    // a turn later, so a repeated run of this effect asks only once
    const timer = setTimeout(() => void loadMore(), 0);
    return () => clearTimeout(timer);
  }, [wantMore, loadMore]);

  function lookFurther() {
    inbox.lookFurther(threads.length, visible.length);
  }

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

  function chooseFolder(next: Folder) {
    setChoosing(false);
    if (next === folder) return;
    cancelSearch();
    setFolder(next);
  }

  if (!user) return null;

  const filterCount = inbox.filter.categories.length + (inbox.filter.important ? 1 : 0);

  function empty() {
    // the settings say whether to show everything, so wait for them
    if (!ready) return <ThreadSkeleton />;
    // with a filter, the messages are shown above the list
    if (threads.length > 0) return undefined;
    if (loading) {
      // with a filter, the first page is the first step of finding its emails
      return active ? (
        <View>
          <FindingCard name={name} loaded={0} checked={0} found={0} onShowAll={inbox.clear} />
          <ThreadSkeleton rows={2} />
        </View>
      ) : (
        <ThreadSkeleton />
      );
    }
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
        icon={query || inInbox ? 'search' : 'send'}
        title={query || inInbox ? 'No messages found' : 'Nothing sent yet'}
        message={query ? `Nothing matches “${query}”.` : inInbox ? 'Your inbox is empty.' : 'Emails you send appear here.'}
        action={query ? { label: 'Clear search', icon: 'x', onPress: cancelSearch } : undefined}
      />
    );
  }

  function listHeader() {
    const showError = error && threads.length > 0;
    const sortingStopped = active && !finding && visible.length === 0 && !!sorting.error && threads.length > 0;
    const nothing = active && !finding && visible.length === 0 && !sorting.error && !error && threads.length > 0;
    return (
      <View>
        {showError && (
          <View style={styles.pad}>
            <Alert>{error}</Alert>
          </View>
        )}
        {active && finding && visible.length === 0 && threads.length > 0 && (
          <View>
            <FindingCard name={name} loaded={threads.length} checked={checked} found={0} onShowAll={inbox.clear} />
            <ThreadSkeleton rows={2} />
          </View>
        )}
        {active && finding && visible.length > 0 && (
          <FindingStrip checked={checked} limit={inbox.scan.limit} found={visible.length} />
        )}
        {sortingStopped && (
          <EmptyState
            icon="alert"
            danger
            title="Sorting stopped"
            message={sorting.error ?? ''}
            action={{ label: 'Try again', icon: 'undo', onPress: sorting.retry }}
          />
        )}
        {active && error && visible.length === 0 && !!nextPage && (
          <View style={styles.pad}>
            <Button kind="secondary" label="Try again" icon="undo" onPress={loadMore} height={44} />
          </View>
        )}
        {nothing && (
          <NothingFound
            name={name}
            checked={threads.length}
            canLookFurther={!!nextPage}
            onLookFurther={lookFurther}
            onShowAll={inbox.clear}
          />
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]} edges={['top', 'left', 'right']}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${query ? 'Search results' : here.name}. Change folder`}
              onPress={() => setChoosing(true)}
              style={({ pressed }) => [styles.title, pressed && styles.pressed]}>
              <AppText variant="largeTitle" numberOfLines={1} style={styles.titleText}>
                {query ? 'Search results' : here.name}
              </AppText>
              <Icon name="chevron" color={theme.muted} size={22} />
            </Pressable>
          </View>
          {inInbox && inbox.sortingEnabled && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={active ? `Filter, ${filterCount} ticked` : 'Filter'}
              onPress={() => setFiltering(true)}
              style={({ pressed }) => [
                styles.filter,
                {
                  backgroundColor: active ? theme.primarySoft : theme.surface,
                  borderColor: active ? theme.primary : theme.borderStrong,
                },
                pressed && styles.pressed,
              ]}>
              <Icon name="filter" color={active ? theme.primaryText : theme.text} size={16} />
              <AppText variant="subheadMedium" color={active ? theme.primaryText : theme.text}>
                Filter
              </AppText>
              {active && (
                <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                  <AppText variant="footnote" color={theme.onPrimary} style={styles.badgeText}>
                    {filterCount}
                  </AppText>
                </View>
              )}
            </Pressable>
          )}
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
              placeholder={here.search}
              placeholderTextColor={theme.muted}
              accessibilityLabel={here.search}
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

      {active && (
        <FilterChips
          filter={inbox.filter}
          options={inbox.options}
          onRemoveCategory={(slug) => inbox.setCategory(slug, false)}
          onRemoveImportant={() => inbox.setImportant(false)}
          onClear={inbox.clear}
        />
      )}
      {inInbox && inbox.note && (
        <DefaultNote
          message={inbox.note}
          onChange={() => router.push('/settings')}
          onDismiss={inbox.dismissNote}
        />
      )}
      {/* with a filter, the finding card says how far the sorting is */}
      {inInbox && !query && !active && <SortingNotice progress={sorting.progress} error={sorting.error} onRetry={sorting.retry} />}

      <FlatList
        // another folder starts at the top
        key={folder}
        data={ready ? visible : []}
        keyExtractor={(thread) => thread.id}
        renderItem={({ item }) => {
          const label = labelOf(item);
          return (
            <ThreadRow
              thread={item}
              label={label}
              waiting={inInbox && !label && !query && sorting.pending.has(item.id)}
              sent={folder === 'sent'}
              onPress={() => router.push({ pathname: '/thread/[id]', params: { id: item.id, folder } })}
            />
          );
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.muted} />}
        // after a failure, wait for the user instead of asking again and again
        onEndReached={() => !error && !active && void loadMore()}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={listHeader()}
        ListEmptyComponent={empty()}
        ListFooterComponent={
          loadingMore && !active ? (
            <ActivityIndicator style={styles.pad} color={theme.muted} />
          ) : active ? (
            !finding && visible.length > 0 && nextPage ? (
              <View style={styles.pad}>
                <Button kind="secondary" label="Look further back" onPress={lookFurther} height={44} />
              </View>
            ) : undefined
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

      {filtering && <FilterSheet onClose={() => setFiltering(false)} />}

      <FolderSheet visible={choosing} current={folder} onChoose={chooseFolder} onClose={() => setChoosing(false)} />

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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 6, minHeight: 44 },
  titleText: { flexShrink: 1 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { lineHeight: 16, fontSize: 12 },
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
