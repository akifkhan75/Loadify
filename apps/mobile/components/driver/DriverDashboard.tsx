import React, { useEffect, useState } from 'react';
import { View, Switch, ActivityIndicator, FlatList, Text, TouchableOpacity, Modal, TextInput } from 'react-native';
import type { ApiDriverOpenOffer } from '@loadify/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import {
    loadDriverHome, changeOnlineStatus, acceptOpenOffer, counterOpenOffer, clearDriverError,
} from '../../store/slices/driverSlice.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { usePolling } from '../../hooks/usePolling.ts';
import { formatMoney } from '../../services/money.ts';
import { parseMoneyInput, toMinorUnits } from '../../services/money.ts';
import styled from 'styled-components/native';
import { useTheme } from '../../hooks/useTheme.ts';
import { SafeAreaView } from 'react-native-safe-area-context';
import DriverLanguageToggle from '../common/DriverLanguageToggle.tsx';

const OfferCard = ({
    offer, busy, onAccept, onCounter,
}: {
    offer: ApiDriverOpenOffer;
    busy: boolean;
    onAccept: (o: ApiDriverOpenOffer) => void;
    onCounter: (o: ApiDriverOpenOffer) => void;
}) => {
    const { t } = useI18n();
    return (
        <CardContainer>
            <CardHeader>
                <View>
                    <FareText>{offer.terms ? formatMoney(offer.terms.amountMinor, offer.terms.currency) : '—'}</FareText>
                    {offer.terms ? <RouteMetaText>{t('offer_valid_for_driver', new Date(offer.terms.expiresAt).toLocaleString())}</RouteMetaText> : null}
                </View>
                <BadgeContainer>
                    <ScheduleBadge>{offer.pickupTime ? new Date(offer.pickupTime).toLocaleString() : t('immediate')}</ScheduleBadge>
                </BadgeContainer>
            </CardHeader>
            <LocationInfo>
                <LocationRow>
                    <LocationLabel>{t('from')}:</LocationLabel>
                    <LocationText>{offer.pickupAddress ?? `${offer.pickupLat?.toFixed(4)}, ${offer.pickupLng?.toFixed(4)}`}</LocationText>
                </LocationRow>
                <LocationRow style={{ marginTop: 4 }}>
                    <LocationLabel>{t('to')}:</LocationLabel>
                    <LocationText>{offer.dropoffAddress ?? `${offer.dropoffLat?.toFixed(4)}, ${offer.dropoffLng?.toFixed(4)}`}</LocationText>
                </LocationRow>
            </LocationInfo>
            {offer.cargo ? (
                <CargoRow>
                    <CargoText>📦 {t('cargo')}: {offer.cargo.type} ({offer.cargo.weightKg.toLocaleString()} kg)</CargoText>
                </CargoRow>
            ) : null}
            <CardActions>
                <ActionButton color="counter" disabled={busy} onPress={() => onCounter(offer)}>
                    <ActionButtonText color="counter">{t('propose')}</ActionButtonText>
                </ActionButton>
                <ActionButton color="accept" disabled={busy} onPress={() => onAccept(offer)}>
                    {busy ? <ActivityIndicator size="small" /> : <ActionButtonText color="accept">{t('accept')}</ActionButtonText>}
                </ActionButton>
            </CardActions>
        </CardContainer>
    );
};

const DriverDashboard: React.FC = () => {
    const { t } = useI18n();
    const { theme } = useTheme();
    const dispatch = useAppDispatch();
    const { account } = useAppSelector(state => state.auth);
    const { isOnline, offers, loading, loaded, busy, error, verificationStatus } = useAppSelector(state => state.driver);

    const [counterTarget, setCounterTarget] = useState<ApiDriverOpenOffer | null>(null);
    const [counterFare, setCounterFare] = useState('');
    const [counterError, setCounterError] = useState<string | null>(null);

    usePolling(() => dispatch(loadDriverHome()), 15000, !!account);
    useEffect(() => () => { dispatch(clearDriverError()); }, [dispatch]);

    if (!account) return null;
    const approved = verificationStatus === 'APPROVED';

    const openCounter = (o: ApiDriverOpenOffer) => {
        setCounterTarget(o);
        setCounterError(null);
        setCounterFare(o.terms ? String(o.terms.amountMinor / 100) : '');
    };

    const submitCounter = async () => {
        if (!counterTarget?.terms) return;
        const major = parseMoneyInput(counterFare);
        if (major === null) {
            setCounterError(t('invalid_fare_desc'));
            return;
        }
        const amountMinor = toMinorUnits(major, counterTarget.terms.currency);
        const offerId = counterTarget.id;
        setCounterTarget(null);
        await dispatch(counterOpenOffer({ offerId, amountMinor }));
    };

    return (
        <Container edges={['top', 'bottom']}>
            <Header>
                <View style={{ flex: 1, marginRight: 8 }}>
                    <WelcomeText>{t('welcome_back', account.name ? account.name.split(' ')[0] : 'Driver')}</WelcomeText>
                    <StatusText isOnline={isOnline}>{isOnline ? t('you_are_online') : t('you_are_offline')}</StatusText>
                </View>
                <HeaderActions>
                    <DriverLanguageToggle style={{ marginRight: 8 }} />
                    <Switch
                        value={isOnline}
                        disabled={!approved || busy === 'status'}
                        onValueChange={(v) => { dispatch(changeOnlineStatus(v)); }}
                        trackColor={{ false: "#767577", true: theme.colors.primary }}
                        thumbColor={"#f4f3f4"}
                    />
                </HeaderActions>
            </Header>
            {error ? <EmptyText style={{ color: '#c0392b', paddingHorizontal: 16 }}>{error}</EmptyText> : null}
            <FlatList
                data={approved ? offers : []}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <OfferCard
                        offer={item}
                        busy={busy === item.id}
                        onAccept={(o) => { dispatch(acceptOpenOffer(o.id)); }}
                        onCounter={openCounter}
                    />
                )}
                ListHeaderComponent={<ListHeaderText>{t('incoming_requests')}</ListHeaderText>}
                ListEmptyComponent={
                    <EmptyContainer>
                        {loading && !loaded ? (
                            <ActivityIndicator size="large" color={theme.colors.primary} />
                        ) : !approved ? (
                            <EmptyText>{t(verificationStatus === 'REJECTED' ? 'approval_rejected_desc' : 'approval_pending_desc')}</EmptyText>
                        ) : (
                            <EmptyText>{isOnline ? t('no_new_requests') : t('go_online_to_receive_requests')}</EmptyText>
                        )}
                    </EmptyContainer>
                }
                contentContainerStyle={{paddingHorizontal: 16}}
            />

            <Modal visible={!!counterTarget} transparent animationType="fade">
                <ModalOverlay>
                    <ModalCard>
                        <ModalTitle>{t('counter_offer')}</ModalTitle>
                        <Text style={{ color: '#666', marginBottom: 12 }}>
                            {counterTarget?.terms ? t('original_fare', formatMoney(counterTarget.terms.amountMinor, counterTarget.terms.currency)) : ''}
                        </Text>
                        <CounterInput
                            value={counterFare}
                            onChangeText={setCounterFare}
                            keyboardType="numeric"
                            placeholder={t('proposed_fare_placeholder')}
                        />
                        {counterError ? <Text style={{ color: '#c0392b', marginTop: 6 }}>{counterError}</Text> : null}
                        <ModalActions>
                            <ModalButton onPress={() => setCounterTarget(null)}>
                                <ModalButtonText>{t('cancel')}</ModalButtonText>
                            </ModalButton>
                            <ModalButton primary onPress={submitCounter}>
                                <ModalButtonText primary>{t('send_offer')}</ModalButtonText>
                            </ModalButton>
                        </ModalActions>
                    </ModalCard>
                </ModalOverlay>
            </Modal>
        </Container>
    );
};

// Styled components
const Container = styled(SafeAreaView)`
    flex: 1;
    background-color: ${props => props.theme.colors.background};
`;
const Header = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: 16px;
    margin-bottom: 16px;
`;
const HeaderActions = styled(View)`
    flex-direction: row;
    align-items: center;
`;
const WelcomeText = styled(Text)`
    font-size: 24px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const StatusText = styled(Text)<{isOnline: boolean}>`
    font-size: 14px;
    color: ${props => props.isOnline ? props.theme.colors.success : props.theme.colors.textSecondary};
`;
const ListHeaderText = styled(Text)`
    font-size: 20px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    margin-bottom: 16px;
`;
const EmptyContainer = styled(View)`
    flex: 1;
    justify-content: center;
    align-items: center;
    padding: 64px;
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
`;
const EmptyText = styled(Text)`
    font-size: 16px;
    color: ${props => props.theme.colors.textSecondary};
    text-align: center;
`;
const CardContainer = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 16px;
    margin-bottom: 16px;
    elevation: 3;
`;
const CardHeader = styled(View)`
    flex-direction: row;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
`;
const FareText = styled(Text)`
    font-size: 24px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const RouteMetaText = styled(Text)`
    font-size: 12px;
    color: ${props => props.theme.colors.textSecondary};
    margin-top: 2px;
`;
const BadgeContainer = styled(View)`
    align-items: flex-end;
`;
const VehicleText = styled(Text)`
    font-size: 13px;
    font-weight: 600;
    color: ${props => props.theme.colors.text};
`;
const ScheduleBadge = styled(Text)`
    font-size: 11px;
    color: #F59E0B;
    background-color: rgba(245, 158, 11, 0.1);
    padding: 2px 6px;
    border-radius: 4px;
    margin-top: 4px;
`;
const CargoRow = styled(View)`
    margin-top: 8px;
    padding-top: 8px;
    border-top-width: 1px;
    border-top-color: ${props => props.theme.colors.border};
`;
const CargoText = styled(Text)`
    font-size: 12px;
    font-weight: 500;
    color: ${props => props.theme.colors.textSecondary};
`;
const LocationInfo = styled(View)`
    border-top-width: 1px;
    border-top-color: ${props => props.theme.colors.border};
    padding-top: 12px;
`;
const LocationRow = styled(View)`
    flex-direction: row;
`;
const LocationLabel = styled(Text)`
    font-weight: 600;
    color: ${props => props.theme.colors.textSecondary};
    width: 50px;
`;
const LocationText = styled(Text)`
    flex: 1;
    color: ${props => props.theme.colors.text};
`;
const CardActions = styled(View)`
    flex-direction: row;
    margin-top: 16px;
    justify-content: space-between;
`;
const ActionButton = styled(TouchableOpacity)<{color: 'accept' | 'reject' | 'counter'}>`
    flex: 1;
    padding: 12px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    background-color: ${props => 
        props.color === 'accept' ? props.theme.colors.primary : 
        props.color === 'counter' ? '#F59E0B' :
        props.theme.colors.background};
    margin: 0 4px;
    align-items: center;
`;
const ActionButtonText = styled(Text)<{color: 'accept' | 'reject' | 'counter'}>`
    font-weight: bold;
    color: ${props => props.color === 'accept' || props.color === 'counter' ? '#FFFFFF' : props.theme.colors.text};
`;

const ModalOverlay = styled(View)`
    flex: 1;
    background-color: rgba(0, 0, 0, 0.5);
    justify-content: center;
    align-items: center;
    padding: 24px;
`;
const ModalCard = styled(View)`
    background-color: ${props => props.theme.colors.card};
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: 24px;
    width: 100%;
    elevation: 5;
`;
const ModalTitle = styled(Text)`
    font-size: 20px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    margin-bottom: 8px;
`;
const CounterInput = styled(TextInput)`
    border-width: 1px;
    border-color: ${props => props.theme.colors.border};
    border-radius: ${props => props.theme.borderRadius.m}px;
    padding: 12px;
    font-size: 18px;
    color: ${props => props.theme.colors.text};
    margin-bottom: 20px;
`;
const ModalActions = styled(View)`
    flex-direction: row;
    justify-content: flex-end;
`;
const ModalButton = styled(TouchableOpacity)<{primary?: boolean}>`
    padding: 10px 16px;
    border-radius: ${props => props.theme.borderRadius.s}px;
    background-color: ${props => props.primary ? props.theme.colors.primary : 'transparent'};
    margin-left: 8px;
`;
const ModalButtonText = styled(Text)<{primary?: boolean}>`
    font-weight: 600;
    color: ${props => props.primary ? '#FFFFFF' : props.theme.colors.textSecondary};
`;

export default DriverDashboard;
