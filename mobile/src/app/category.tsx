import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttentionSheet } from '@/components/attention-sheet';
import { CategoryForm, type CategoryValues } from '@/components/category-form';
import { AppText, Button, EmptyState, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { ApiError, createCategory, removeCategory, updateCategory } from '@/lib/api';
import { emails, nextColor } from '@/lib/category-utils';
import { useCategories } from '@/lib/categories';
import { useSorting } from '@/lib/sorting';
import { useAiSettings } from '@/lib/use-ai-settings';

type Asking = { kind: 'save'; values: CategoryValues } | { kind: 'remove' };

/** A new category, or one of the user's own when a `slug` is given. */
export default function CategoryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const sorting = useSorting();
  const ai = useAiSettings();
  const { categories, failed, reload, replace } = useCategories();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reloadAi = ai.reload;
  useEffect(() => {
    void reloadAi();
    // the numbers of emails change while the inbox is sorted
    void reload();
  }, [reloadAi, reload]);

  const service = ai.provider?.label ?? 'the AI service';
  const sends = ai.settings?.sorting_enabled;
  const editing = slug !== undefined;
  const category = editing ? categories?.own.find((item) => item.slug === slug) : undefined;

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/categories');
  }

  function failedWith(cause: unknown, fallback: string): string {
    return cause instanceof ApiError && cause.status > 0 && cause.status < 500 ? cause.message : fallback;
  }

  async function create(values: CategoryValues) {
    setSaving(true);
    setError(null);
    try {
      const { category: created } = await createCategory(values);
      replace((all) => all && { ...all, own: [...all.own, created] });
      close();
    } catch (cause) {
      setError(failedWith(cause, 'Could not save the category. Nothing was changed. Check your connection and try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function save(values: CategoryValues) {
    if (!category) return;
    setSaving(true);
    setError(null);
    try {
      const changes: { name?: string; criteria?: string } = {};
      if (values.name !== category.name) changes.name = values.name;
      if (values.criteria !== category.criteria) changes.criteria = values.criteria;
      const { category: saved } = await updateCategory(category.slug, changes);
      replace((all) => all && { ...all, own: all.own.map((item) => (item.slug === saved.slug ? saved : item)) });
      sorting.reset();
      setAsking(null);
      close();
    } catch (cause) {
      setError(failedWith(cause, 'Could not save the category. Nothing was changed. Check your connection and try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!category) return;
    setSaving(true);
    setError(null);
    try {
      await removeCategory(category.slug);
      replace((all) => all && { ...all, own: all.own.filter((item) => item.slug !== category.slug) });
      sorting.reset();
      setAsking(null);
      close();
    } catch (cause) {
      setError(failedWith(cause, 'Could not remove the category. Nothing was changed. Check your connection and try again.'));
    } finally {
      setSaving(false);
    }
  }

  /** The numbers shown in the sheet are the latest ones. */
  async function ask(next: Asking) {
    setError(null);
    await reload();
    setAsking(next);
  }

  function sheet() {
    if (!asking || !category) return null;
    const count = category.emails;
    const sendPoint = sends ? [`Their sender, subject and first part of the text go to ${service} again.`] : [];
    const cancel = () => {
      setAsking(null);
      setError(null);
    };

    if (asking.kind === 'remove') {
      return (
        <AttentionSheet
          title={`Remove ${category.name}?`}
          intro="The category and its criteria are deleted. You cannot undo this."
          points={
            count > 0
              ? [
                  `The ${emails(count)} labelled ${category.name} lose that label.`,
                  'They are sorted again into your other categories the next time you open your inbox.',
                  ...sendPoint,
                  'Nothing is deleted from Gmail.',
                ]
              : ['No emails have this label yet.', 'Nothing is deleted from Gmail.']
          }
          confirm="Remove category"
          danger
          busy={saving}
          error={error}
          onCancel={cancel}
          onConfirm={remove}
        />
      );
    }

    const criteriaChanged = asking.values.criteria !== category.criteria;
    return (
      <AttentionSheet
        title={`Save changes to ${category.name}?`}
        intro={
          criteriaChanged
            ? 'You changed the criteria, so the AI has to read the emails in this category again.'
            : 'Only the name changed, so nothing has to be sorted again.'
        }
        points={
          criteriaChanged
            ? [
                count > 0 ? `The ${emails(count)} now labelled ${category.name} lose that label.` : 'No emails have this label yet.',
                ...(count > 0 ? ['They are sorted again the next time you open your inbox.'] : []),
                ...sendPoint,
                'Nothing is changed or deleted in Gmail.',
              ]
            : [
                'The new name shows in your inbox at once.',
                count > 0 ? `The ${emails(count)} keep their label.` : 'No emails have this label yet.',
                ...(sends ? [`Nothing is sent to ${service}.`] : []),
              ]
        }
        confirm={criteriaChanged ? 'Save and re-sort' : 'Save'}
        busy={saving}
        error={error}
        onCancel={cancel}
        onConfirm={() => save(asking.values)}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.nav, { borderBottomColor: theme.border }]}>
        <IconButton icon="back" label="Back" onPress={close} disabled={saving} />
        <AppText variant="navTitle" style={styles.flex} numberOfLines={1}>
          {category ? `Edit ${category.name}` : 'New category'}
        </AppText>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={{ backgroundColor: theme.bg }}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled">
          {!categories && failed && (
            <>
              <EmptyState
                icon="alert"
                danger
                title="Could not load your categories"
                message="They are safe. Check your connection and try again."
              />
              <Button kind="secondary" label="Try again" icon="undo" onPress={reload} />
            </>
          )}
          {!categories && !failed && <ActivityIndicator accessibilityLabel="Loading" color={theme.muted} />}

          {categories && editing && !category && (
            <EmptyState
              icon="alert"
              title="Category not found"
              message="It may have been removed on another device."
              action={{ label: 'Back to categories', icon: 'back', onPress: close }}
            />
          )}

          {categories && (!editing || category) && (
            <CategoryForm
              key={category?.slug ?? 'new'}
              limits={categories.limits}
              initial={category ? { name: category.name, slug: category.slug, criteria: category.criteria } : null}
              color={category?.color ?? nextColor(categories.own)}
              sortedEmails={category?.emails ?? 0}
              error={asking ? null : error}
              saving={saving && !asking}
              onSave={category ? (values) => ask({ kind: 'save', values }) : create}
              onRemove={category ? () => ask({ kind: 'remove' }) : undefined}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {sheet()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  body: { padding: 16, paddingTop: 20, gap: 12 },
});
