import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useI18n } from '../../hooks/useI18n.ts';
import { useTheme } from '../../hooks/useTheme.ts';

interface DriverLanguageToggleProps {
  style?: object;
}

const DriverLanguageToggle: React.FC<DriverLanguageToggleProps> = ({ style }) => {
  const { language, setLanguage, t } = useI18n();
  const { theme } = useTheme();

  const isUrdu = language === 'ur';

  const handleToggle = () => {
    const nextLang = isUrdu ? 'en' : 'ur';
    setLanguage(nextLang);
  };

  return (
    <TouchableOpacity
      onPress={handleToggle}
      activeOpacity={0.7}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={isUrdu ? "Switch to English" : "اردو میں تبدیل کریں"}
      accessibilityHint="Toggles interface language between English and Urdu"
      style={[
        styles.button,
        {
          backgroundColor: theme.colors.card,
          borderColor: theme.colors.primary,
        },
        style,
      ]}
    >
      <Text style={[styles.text, { color: theme.colors.text }]}>
        🌐 {isUrdu ? 'English' : 'اردو'}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1.5,
    minHeight: 36,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
});

export default DriverLanguageToggle;
