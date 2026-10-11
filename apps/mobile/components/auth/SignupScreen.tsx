import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, Text, TouchableOpacity, ScrollView, TextInput, Alert } from 'react-native';
import { useI18n } from '../../hooks/useI18n.ts';
import { Gender, AppView } from '../../types/types.ts';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { signupUser, setView, clearAuthError } from '../../store/slices/authSlice.ts';
import styled from 'styled-components/native';
import { useTheme } from '../../hooks/useTheme.ts';
import Icon from '../common/Icon.tsx';
import { SafeAreaView } from 'react-native-safe-area-context';

type SignupStep = 'selectType' | 'userForm' | 'driverForm';

const SignupScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
    const { t } = useI18n();
    const { theme } = useTheme();
    const dispatch = useAppDispatch();
    const { status, error: authError } = useAppSelector(state => state.auth);
    
    const [step, setStep] = useState<SignupStep>('selectType');
    const [formData, setFormData] = useState({
        type: 'user',
        name: '',
        mobile: '',
        password: '',
        licenseNumber: '',
        vehicleMake: '',
        vehicleModel: '',
        vehicleReg: '',
    });
    
    const [localError, setLocalError] = useState('');
    const isLoading = status === 'loading';

    useEffect(() => {
        dispatch(clearAuthError());
    }, [dispatch]);

    useEffect(() => {
        if (authError) {
            setLocalError(authError);
        }
    }, [authError]);

    const handleSubmit = () => {
        setLocalError('');
        const trimmedMobile = formData.mobile.trim();
        const trimmedName = formData.name.trim();

        if (!trimmedName) {
            setLocalError('Please enter your full name.');
            return;
        }

        if (!/^\+?\d{10,13}$/.test(trimmedMobile)) {
            setLocalError(t('error_invalid_mobile'));
            return;
        }

        if (formData.password.length < 6) {
            setLocalError(t('error_password_length'));
            return;
        }

        const nameParts = trimmedName.split(' ');
        const firstName = nameParts[0] || 'User';
        const lastName = nameParts.slice(1).join(' ') || '';

        const payload: any = {
            mobile: trimmedMobile,
            password: formData.password,
            role: formData.type === 'driver' ? 'DRIVER' : 'USER',
            firstName,
            lastName,
        };

        dispatch(signupUser(payload));
    };

    const renderHeader = (titleKey: string) => (
        <Header>
            <BackButton onPress={() => step === 'selectType' ? navigation.goBack() : setStep('selectType')}>
                <Icon name="arrow-left" size={24} color={theme.colors.text} />
            </BackButton>
            <HeaderText>{t(titleKey)}</HeaderText>
            <View style={{width: 24}}/>
        </Header>
    );

    const renderSelectType = () => (
        <>
            {renderHeader('create_new_account')}
            <ContentContainer>
                <SelectionTitle>{t('join_as')}</SelectionTitle>
                <TypeButton onPress={() => { setFormData({...formData, type: 'user'}); setStep('userForm'); }}>
                    <Icon name="user" size={48} color={theme.colors.primary} />
                    <TypeButtonText>{t('i_am_a_user')}</TypeButtonText>
                </TypeButton>
                <TypeButton onPress={() => { setFormData({...formData, type: 'driver'}); setStep('driverForm'); }}>
                    <Icon name="truck" type="material" size={48} color={theme.colors.primary} />
                    <TypeButtonText>{t('i_am_a_driver')}</TypeButtonText>
                </TypeButton>
            </ContentContainer>
        </>
    );

    const renderForm = (isDriver: boolean) => (
      <>
        {renderHeader(isDriver ? 'driver_signup_title' : 'user_signup_title')}
        <FormScrollView>
            <FormSection>
                <FormSectionTitle>{t('personal_info')}</FormSectionTitle>
                <StyledInput
                    placeholder={t('full_name')}
                    value={formData.name}
                    onChangeText={(val: string) => setFormData({...formData, name: val})}
                    editable={!isLoading}
                />
                <StyledInput
                    placeholder={t('mobileNumber')}
                    value={formData.mobile}
                    onChangeText={(val: string) => setFormData({...formData, mobile: val})}
                    keyboardType="phone-pad"
                    editable={!isLoading}
                />
                <StyledInput
                    placeholder={t('passwordPlaceholder')}
                    value={formData.password}
                    onChangeText={(val: string) => setFormData({...formData, password: val})}
                    secureTextEntry
                    editable={!isLoading}
                />
            </FormSection>

            {isDriver && (
                <FormSection>
                    <FormSectionTitle>{t('vehicle_info_title')}</FormSectionTitle>
                    <StyledInput
                        placeholder="Vehicle Make (e.g. Suzuki)"
                        value={formData.vehicleMake}
                        onChangeText={(val: string) => setFormData({...formData, vehicleMake: val})}
                        editable={!isLoading}
                    />
                    <StyledInput
                        placeholder="Vehicle Model (e.g. Ravi 2022)"
                        value={formData.vehicleModel}
                        onChangeText={(val: string) => setFormData({...formData, vehicleModel: val})}
                        editable={!isLoading}
                    />
                    <StyledInput
                        placeholder="Registration Number (e.g. LEA-4921)"
                        value={formData.vehicleReg}
                        onChangeText={(val: string) => setFormData({...formData, vehicleReg: val})}
                        editable={!isLoading}
                    />
                </FormSection>
            )}

            {localError ? <ErrorText>{localError}</ErrorText> : null}

            <SubmitButton onPress={handleSubmit} disabled={isLoading}>
              {isLoading ? <ActivityIndicator color="white" /> : <SubmitButtonText>{t('createAccount')}</SubmitButtonText>}
            </SubmitButton>
        </FormScrollView>
      </>
    );

    return (
        <Container>
            {step === 'selectType' && renderSelectType()}
            {step === 'userForm' && renderForm(false)}
            {step === 'driverForm' && renderForm(true)}
        </Container>
    );
};

const Container = styled(SafeAreaView)`
    flex: 1;
    background-color: ${props => props.theme.colors.background};
`;

const Header = styled(View)`
    flex-direction: row;
    padding: 16px;
    align-items: center;
    justify-content: space-between;
    border-bottom-width: 1px;
    border-bottom-color: ${props => props.theme.colors.border};
`;

const HeaderText = styled(Text)`
    font-size: 20px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;

const BackButton = styled(TouchableOpacity)``;

const ContentContainer = styled(View)`
    flex: 1;
    justify-content: center;
    align-items: center;
    padding: 16px;
`;

const SelectionTitle = styled(Text)`
    font-size: 24px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    margin-bottom: 32px;
`;

const TypeButton = styled(TouchableOpacity)`
    background-color: ${props => props.theme.colors.card};
    padding: 32px;
    border-radius: ${props => props.theme.borderRadius.l}px;
    align-items: center;
    width: 100%;
    margin-bottom: 16px;
    elevation: 4;
`;

const TypeButtonText = styled(Text)`
    font-size: 18px;
    font-weight: 600;
    color: ${props => props.theme.colors.text};
    margin-top: 16px;
`;

const FormScrollView = styled(ScrollView).attrs({
    contentContainerStyle: { padding: 16 }
})``;

const FormSection = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 16px;
    margin-bottom: 16px;
`;

const FormSectionTitle = styled(Text)`
    font-size: 18px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    margin-bottom: 16px;
`;

const StyledInput = styled(TextInput).attrs(props => ({
    placeholderTextColor: props.theme.colors.textSecondary
}))`
    background-color: ${props => props.theme.colors.background};
    padding: 14px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    font-size: 16px;
    color: ${props => props.theme.colors.text};
    margin-bottom: 16px;
`;

const ErrorText = styled(Text)`
    color: ${props => props.theme.colors.danger || '#E53E3E'};
    font-size: 14px;
    margin-bottom: 16px;
    text-align: center;
`;

const SubmitButton = styled(TouchableOpacity)`
    background-color: ${props => props.theme.colors.primary};
    padding: 16px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    align-items: center;
`;
const SubmitButtonText = styled(Text)`
    color: ${props => props.theme.colors.card};
    font-size: 16px;
    font-weight: bold;
`;

export default SignupScreen;
