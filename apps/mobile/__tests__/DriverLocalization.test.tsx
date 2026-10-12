import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import DriverLanguageToggle from '../components/common/DriverLanguageToggle.tsx';
import { LanguageContext } from '../context/LanguageContext.tsx';
import { ThemeProvider } from '../context/ThemeContext.tsx';
import { themes } from '../theme.ts';
import en from '../locales/en.json';
import ur from '../locales/ur.json';
import ar from '../locales/ar.json';

describe('Driver Urdu / Bilingual Localization (UX-05)', () => {
  describe('Translation Dictionaries Parity', () => {
    const requiredKeys = [
      'active_shipment',
      'pickup',
      'dropoff',
      'en_route_pickup',
      'arrived_at_pickup',
      'in_transit',
      'arrived_at_delivery',
      'delivered_pending_cash',
      'mark_arrived_pickup',
      'start_trip',
      'mark_arrived_delivery',
      'complete_delivery_otp',
      'confirm_cash_collection',
      'cash_collected',
      'enter_delivery_otp',
      'ask_customer_otp',
      'delivery_otp_label',
      'verify_and_complete',
      'invalid_otp_title',
      'invalid_otp_desc',
      'delivery_verified_title',
      'delivery_verified_desc',
      'cash_recorded_desc',
      'completed_deliveries',
      'trips_count',
      'commission_rate',
      'standard_commission',
      'freight_payout',
      'platform_commission_deduction',
      'yesterday_time',
      'cargo',
      'commercial_freight',
      'counter_offer',
      'original_fare',
      'proposed_fare_placeholder',
      'invalid_fare_title',
      'invalid_fare_desc',
      'counter_submitted_desc',
      'immediate',
      'switch_to_urdu',
      'switch_to_english',
    ];

    it('contains all required driver keys across en, ur, and ar dictionaries', () => {
      requiredKeys.forEach((key) => {
        expect(en).toHaveProperty(key);
        expect(ur).toHaveProperty(key);
        expect(ar).toHaveProperty(key);
      });
    });

    it('provides authentic Urdu terminology for key trucking operations', () => {
      expect((ur as any).en_route_pickup).toBe('پک اپ کے راستے میں');
      expect((ur as any).in_transit).toBe('منزل کی طرف روانہ');
      expect((ur as any).delivered_pending_cash).toBe('سامان پہنچا دیا گیا — کیش وصولی باقی ہے');
      expect((ur as any).enter_delivery_otp).toBe('ڈلیوری او ٹی پی درج کریں');
      expect((ur as any).ask_customer_otp).toBe('کسٹمر سے 4 ہندسوں کا تصدیقی کوڈ حاصل کریں۔');
      expect((ur as any).cash_collected).toBe('کیش وصول ہو گیا');
      expect((ur as any).completed_deliveries).toBe('مکمل شدہ ڈلیوریز');
      expect((ur as any).counter_offer).toBe('جوابی پیشکش');
    });
  });

  describe('DriverLanguageToggle Component', () => {
    it('renders "🌐 اردو" when active language is English and triggers toggle to Urdu on press', async () => {
      const mockSetLanguage = jest.fn();
      const mockContext = {
        language: 'en' as const,
        setLanguage: mockSetLanguage,
        t: (key: string) => (en as any)[key] || key,
        dir: 'ltr' as const,
        isRTL: false,
        isLanguageLoaded: true,
      };

      let renderer: ReactTestRenderer.ReactTestRenderer;
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(
          <LanguageContext.Provider value={mockContext}>
            <ThemeProvider theme={themes.light}>
              <DriverLanguageToggle />
            </ThemeProvider>
          </LanguageContext.Provider>
        );
      });

      const root = renderer!.root;
      const json = JSON.stringify(renderer!.toJSON());
      expect(json).toContain('اردو');

      const button = root.findByProps({ accessibilityRole: 'button' });
      await ReactTestRenderer.act(async () => {
        button.props.onPress();
      });

      expect(mockSetLanguage).toHaveBeenCalledWith('ur');
    });

    it('renders "🌐 English" when active language is Urdu and triggers toggle to English on press', async () => {
      const mockSetLanguage = jest.fn();
      const mockContext = {
        language: 'ur' as const,
        setLanguage: mockSetLanguage,
        t: (key: string) => (ur as any)[key] || key,
        dir: 'rtl' as const,
        isRTL: true,
        isLanguageLoaded: true,
      };

      let renderer: ReactTestRenderer.ReactTestRenderer;
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(
          <LanguageContext.Provider value={mockContext}>
            <ThemeProvider theme={themes.light}>
              <DriverLanguageToggle />
            </ThemeProvider>
          </LanguageContext.Provider>
        );
      });

      const root = renderer!.root;
      const json = JSON.stringify(renderer!.toJSON());
      expect(json).toContain('English');

      const button = root.findByProps({ accessibilityRole: 'button' });
      await ReactTestRenderer.act(async () => {
        button.props.onPress();
      });

      expect(mockSetLanguage).toHaveBeenCalledWith('en');
    });
  });
});
