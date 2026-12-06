import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { CategoryChip } from '@/components/category-chip';
import { Alert, AppText, Button } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Categories, CategoryColor } from '@/lib/api';
import { emails, isSlug, slugify } from '@/lib/category-utils';

export type CategoryValues = { name: string; slug: string; criteria: string };

/** Where a message from the server belongs, judged by its words. */
function fieldOf(message: string): 'name' | 'slug' | 'criteria' | null {
  const text = message.toLowerCase();
  if (text.includes('slug')) return 'slug';
  if (text.includes('name')) return 'name';
  if (text.includes('characters') || text.includes('describe')) return 'criteria';
  return null;
}

/**
 * The fields for a new category, or for changing one of the user's own.
 * Saving is done by the parent, which may ask the user first. It passes a message if that fails.
 */
export function CategoryForm({
  limits,
  initial,
  color,
  sortedEmails,
  error,
  saving,
  onSave,
  onRemove,
}: {
  limits: Categories['limits'];
  /** the saved category when changing one; the slug cannot change then */
  initial: CategoryValues | null;
  color: CategoryColor;
  /** how many emails now carry this category's label */
  sortedEmails: number;
  error: string | null;
  saving: boolean;
  onSave: (values: CategoryValues) => void;
  onRemove?: () => void;
}) {
  const theme = useTheme();
  const editing = initial !== null;
  const [name, setName] = useState(initial?.name ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  // until the user types in the slug box, it follows the name
  const [slugEdited, setSlugEdited] = useState(false);
  const [criteria, setCriteria] = useState(initial?.criteria ?? '');
  const [tried, setTried] = useState(false);
  // what the server said, shown at the field it is about until the user changes something
  const [dismissed, setDismissed] = useState<string | null>(null);

  const cleanName = name.trim().replace(/\s+/g, ' ');
  const cleanCriteria = criteria.trim();
  const shownSlug = editing || slugEdited ? slug : slugify(name, limits.max_slug);

  const problems = {
    name: cleanName ? null : 'Give the category a name.',
    slug: isSlug(shownSlug, limits.max_slug)
      ? null
      : `Use lowercase letters, numbers and single dashes, up to ${limits.max_slug} characters.`,
    criteria:
      cleanCriteria.length >= limits.min_criteria
        ? null
        : `Write at least ${limits.min_criteria} characters, so the AI knows what to look for.`,
  };
  const server = error && error !== dismissed ? error : null;
  const serverField = server ? fieldOf(server) : null;
  const show = (key: keyof typeof problems) =>
    (tried || (key === 'criteria' && cleanCriteria.length > 0 && criteria !== initial?.criteria)) && problems[key]
      ? problems[key]
      : serverField === key
        ? server
        : null;
  const generalError = server && !serverField ? server : null;

  const changed = editing && (cleanName !== initial.name || cleanCriteria !== initial.criteria);
  const valid = !problems.name && !problems.slug && !problems.criteria;
  const criteriaChanged = editing && cleanCriteria !== initial.criteria;

  function submit() {
    setTried(true);
    setDismissed(null);
    if (!valid || saving) return;
    onSave({ name: cleanName, slug: shownSlug, criteria: cleanCriteria });
  }

  return (
    <View style={styles.form}>
      <Field
        label="Name"
        counter={`${cleanName.length} / ${limits.max_name}`}
        error={show('name')}
        inputProps={{
          value: name,
          maxLength: limits.max_name,
          editable: !saving,
          onChangeText: (value) => {
            setName(value);
            setDismissed(error);
          },
        }}
      />
      <Field
        label="Slug"
        help={
          editing
            ? 'Used inside saved labels, so it cannot change after you save.'
            : 'Letters, numbers and dashes. It follows the name until you edit it, and cannot change after you save.'
        }
        error={show('slug')}
        locked={editing}
        inputProps={{
          value: shownSlug,
          maxLength: limits.max_slug,
          editable: !saving && !editing,
          autoCapitalize: 'none',
          autoCorrect: false,
          onChangeText: (value) => {
            setSlug(value);
            setSlugEdited(true);
            setDismissed(error);
          },
        }}
      />
      <Field
        label="Criteria"
        counter={`${cleanCriteria.length} / ${limits.max_criteria}`}
        counterWarn={cleanCriteria.length > 0 && cleanCriteria.length < limits.min_criteria}
        help="Say what to look for in an email, and what does not belong. The AI reads this for every email it sorts."
        error={show('criteria')}
        inputProps={{
          value: criteria,
          maxLength: limits.max_criteria,
          editable: !saving,
          multiline: true,
          textAlignVertical: 'top',
          onChangeText: (value) => {
            setCriteria(value);
            setDismissed(error);
          },
        }}
      />

      {criteriaChanged && sortedEmails > 0 && (
        <View accessibilityLiveRegion="polite" style={[styles.warning, { backgroundColor: theme.warningSoft }]}>
          <AppText variant="footnote" color={theme.warning}>
            {`Changing the criteria removes the ${initial.name} label from the ${emails(sortedEmails)} already sorted. They are sorted again the next time you open your inbox.`}
          </AppText>
        </View>
      )}

      <View style={styles.preview}>
        <CategoryChip name={cleanName || 'Name'} color={color} />
        <AppText variant="footnote" color={theme.muted} style={styles.flex}>
          The colour is chosen for you. This is how the category looks in your inbox.
        </AppText>
      </View>

      {generalError && <Alert>{generalError}</Alert>}

      <Button
        label={editing ? 'Save changes' : 'Save category'}
        onPress={submit}
        loading={saving}
        disabled={editing && !changed}
      />
      {onRemove && <Button kind="secondary" label="Remove category" onPress={onRemove} disabled={saving} />}
    </View>
  );
}

function Field({
  label,
  help,
  counter,
  counterWarn = false,
  error,
  locked = false,
  inputProps,
}: {
  label: string;
  help?: string;
  counter?: string;
  counterWarn?: boolean;
  error: string | null;
  locked?: boolean;
  inputProps: TextInputProps;
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppText variant="subheadMedium">{label}</AppText>
        {counter && (
          <AppText variant="footnote" color={counterWarn ? theme.danger : theme.muted}>
            {counter}
          </AppText>
        )}
      </View>
      {help && (
        <AppText variant="footnote" color={theme.muted}>
          {help}
        </AppText>
      )}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        {...inputProps}
        style={[
          styles.input,
          inputProps.multiline && styles.multiline,
          {
            color: locked ? theme.muted : theme.text,
            backgroundColor: locked ? theme.subtle : theme.surface,
            borderColor: error ? theme.danger : theme.borderStrong,
          },
        ]}
      />
      {error && (
        <AppText variant="footnote" color={theme.danger} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: 16 },
  field: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  input: {
    fontFamily: fonts.regular,
    fontSize: 16,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  multiline: { minHeight: 120, lineHeight: 24 },
  warning: { borderRadius: 10, padding: 12 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
