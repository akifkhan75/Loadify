import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, ActivityIndicator, TextInput, Text, ScrollView, Image, Share } from 'react-native';
import styled from 'styled-components/native';
import { useTheme } from '../../hooks/useTheme.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import {
    setPickupAddress, setDropoffAddress, setPin, setWeightKg, setDescription, clearError, resetBooking,
    submitBooking, refreshJourney, acceptOffer, restoreJourney, submitReview,
    setVehicleCategory, loadCategories, fillFromPrompt,
} from '../../store/slices/bookingSlice.ts';
import {
    journeyPhase, liveOffers, validateDraft, statusKey, codeToShow,
    OFFERS_POLL_MS, ACTIVE_POLL_MS, isFinished,
} from '../../services/journey.ts';
import { formatMoney } from '../../services/money.ts';
import { usePolling } from '../../hooks/usePolling.ts';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import ChatModal from '../ChatModal.tsx';
import Icon from '../common/Icon.tsx';
import RatingScreen from '../RatingScreen.tsx';
import { SafeAreaView } from 'react-native-safe-area-context';

type Which = 'pickup' | 'dropoff';

const UserHome: React.FC<{ navigation: any }> = ({ navigation }) => {
    const { t } = useI18n();
    const { theme } = useTheme();
    const dispatch = useAppDispatch();
    const { account } = useAppSelector(state => state.auth);
    const { draft, shipment, offers, handoverCodes, driverLocation, submitting, accepting, pendingShipmentId, reviewSubmitted, restoring, error, categories, parsing } =
        useAppSelector(state => state.booking);

    const [placing, setPlacing] = useState<Which>('pickup');
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [prompt, setPrompt] = useState('');

    const phase = journeyPhase(shipment, offers);
    const shipmentId = shipment?.id ?? null;
    const polling = !!shipmentId && !isFinished(shipment!.status);

    // Resume whatever is in progress on the server (app restart, new device).
    useEffect(() => { dispatch(restoreJourney()); dispatch(loadCategories()); }, [dispatch]);

    usePolling(
        () => dispatch(refreshJourney(shipmentId!)),
        phase === 'OFFERS' || phase === 'AWAITING_OFFERS' ? OFFERS_POLL_MS : ACTIVE_POLL_MS,
        polling,
    );

    if (!account) {
        return <Container><ActivityIndicator size="large" color={theme.colors.primary} /></Container>;
    }

    const errors = validateDraft(draft).errors;
    const showError = error ? <ErrorText>{t(error)}</ErrorText> : null;
    const money = (m: { amountMinor: number; currency: string } | null) => (m ? formatMoney(m.amountMinor, m.currency) : '—');
    const code = shipment ? codeToShow(shipment, handoverCodes) : null;
    const driverName = shipment?.driver?.name ?? t('driver_label');

    const renderInput = () => (
        <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }}>
            <PanelTitle>{t('where_to')}</PanelTitle>
            <PinRow>
                <PinChoice selected={placing === 'pickup'} onPress={() => setPlacing('pickup')}>
                    <PinChoiceText selected={placing === 'pickup'}>{draft.pickupPin ? t('pickup_pin_set') : t('set_pickup_on_map')}</PinChoiceText>
                </PinChoice>
                <PinChoice selected={placing === 'dropoff'} onPress={() => setPlacing('dropoff')}>
                    <PinChoiceText selected={placing === 'dropoff'}>{draft.dropoffPin ? t('dropoff_pin_set') : t('set_dropoff_on_map')}</PinChoiceText>
                </PinChoice>
            </PinRow>
            <PanelSubtitle>{t(placing === 'pickup' ? 'tap_map_pickup' : 'tap_map_dropoff')}</PanelSubtitle>
            <LocationInput
                value={prompt}
                onChangeText={setPrompt}
                multiline
                maxLength={500}
                placeholder={t('ai_prompt_placeholder')}
            />
            <PanelSubtitle>{t('ai_prompt_hint')}</PanelSubtitle>
            <SecondaryButton disabled={parsing || prompt.trim().length < 10} onPress={() => dispatch(fillFromPrompt(prompt))}>
                {parsing ? <ActivityIndicator /> : <SecondaryButtonText>{t('fill_from_prompt')}</SecondaryButtonText>}
            </SecondaryButton>
            <LocationInput value={draft.pickupAddress} onChangeText={(v: string) => dispatch(setPickupAddress(v))} placeholder={t('pickup_address_optional')} />
            <LocationInput value={draft.dropoffAddress} onChangeText={(v: string) => dispatch(setDropoffAddress(v))} placeholder={t('dropoff_address_optional')} />
            <LocationInput value={draft.weightKg} onChangeText={(v: string) => dispatch(setWeightKg(v))} keyboardType="numeric" placeholder={t('cargo_weight_placeholder')} />
            {categories.length > 0 ? (
                <View>
                    <PanelSubTitle>{t('vehicle_type')}</PanelSubTitle>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <VehicleCard isSelected={draft.vehicleCategoryId === null} onPress={() => dispatch(setVehicleCategory(null))}>
                            <VehicleName isSelected={draft.vehicleCategoryId === null}>{t('any_vehicle')}</VehicleName>
                        </VehicleCard>
                        {categories.map(c => (
                            <VehicleCard key={c.id} isSelected={draft.vehicleCategoryId === c.id} onPress={() => dispatch(setVehicleCategory(c.id))}>
                                <VehicleName isSelected={draft.vehicleCategoryId === c.id}>{c.name}</VehicleName>
                                <EtaText>{t('vehicle_capacity_kg', c.maxPayloadCapacity.toLocaleString())}</EtaText>
                            </VehicleCard>
                        ))}
                    </ScrollView>
                </View>
            ) : null}
            <LocationInput value={draft.description} onChangeText={(v: string) => dispatch(setDescription(v))} placeholder={t('cargo_description_placeholder')} />
            {Object.values(errors).length > 0 && (draft.pickupPin || draft.dropoffPin || draft.weightKg) ? (
                <ErrorText>{t(Object.values(errors)[0] as string)}</ErrorText>
            ) : null}
            {showError}
            <PrimaryButton disabled={submitting} onPress={() => dispatch(submitBooking())}>
                {submitting ? <ActivityIndicator color="white" /> : <PrimaryButtonText>{t(pendingShipmentId ? 'finish_booking' : 'request_offers')}</PrimaryButtonText>}
            </PrimaryButton>
            {pendingShipmentId ? <PanelSubtitle>{t('needs_quote_desc')}</PanelSubtitle> : null}
        </ScrollView>
    );

    const renderWaiting = () => (
        <CenteredPanel>
            <ActivityIndicator color={theme.colors.primary} />
            <PanelTitle>{t('waiting_for_offers')}</PanelTitle>
            <PanelSubtitle>{t('waiting_for_offers_desc')}</PanelSubtitle>
            {shipment?.quote ? <FareText>{money(shipment.quote)}</FareText> : null}
        </CenteredPanel>
    );

    const renderOffers = () => (
        <View>
            <PanelTitle>{t('choose_an_offer')}</PanelTitle>
            {showError}
            <ScrollView style={{ maxHeight: 340 }}>
                {liveOffers(offers).map(o => (
                    <DriverCard key={o.id}>
                        <View style={{ flex: 1 }}>
                            <DriverName>{o.driverName ?? t('driver_label')}</DriverName>
                            {o.vehicle ? <EtaText>{o.vehicle.make} {o.vehicle.model} {o.vehicle.year}</EtaText> : null}
                            {o.terms?.proposedBy !== 'DRIVER' || !o.terms ? null : <EtaText>{t('offer_countered_note')}</EtaText>}
                            {o.terms ? <EtaText>{t('offer_valid_until', new Date(o.terms.expiresAt).toLocaleTimeString())}</EtaText> : null}
                        </View>
                        <FareInfo>
                            <FareText>{money(o.terms)}</FareText>
                            <ActionButton primary disabled={accepting !== null} onPress={() => dispatch(acceptOffer(o.id))}>
                                {accepting === o.id ? <ActivityIndicator color="white" /> : <ActionButtonText primary>{t('accept_offer')}</ActionButtonText>}
                            </ActionButton>
                        </FareInfo>
                    </DriverCard>
                ))}
            </ScrollView>
            <PanelSubtitle>{t('pay_cash_note')}</PanelSubtitle>
        </View>
    );

    const renderActive = () => (
        <CenteredPanel>
            <PanelTitle>{t(statusKey(shipment!.status))}</PanelTitle>
            <DriverName>{driverName}</DriverName>
            {shipment!.fare ? <FareText>{money(shipment!.fare)}</FareText> : null}
            {code ? (
                <OtpCard>
                    <OtpLabel>{t(code.kind === 'pickup' ? 'pickup_code_label' : 'delivery_code_label')}</OtpLabel>
                    <OtpCode>{code.code}</OtpCode>
                    <OtpInstruction>{t(code.kind === 'pickup' ? 'pickup_code_instruction' : 'delivery_code_instruction')}</OtpInstruction>
                    {code.kind === 'delivery' ? (
                        <SecondaryButton onPress={() => { Share.share({ message: t('share_delivery_code_message', code.code) }).catch(() => undefined); }}>
                            <SecondaryButtonText>{t('share_delivery_code')}</SecondaryButtonText>
                        </SecondaryButton>
                    ) : null}
                </OtpCard>
            ) : null}
            {driverLocation?.timestamp ? <EtaText>{t('driver_location_updated', new Date(driverLocation.timestamp).toLocaleTimeString())}</EtaText> : null}
            {shipment!.chatId ? (
                <CardActions>
                    <ActionButton onPress={() => setIsChatOpen(true)}>
                        <Icon name="message-square" size={20} color="#333" style={{ marginRight: 8 }} />
                        <ActionButtonText>{t('chat')}</ActionButtonText>
                    </ActionButton>
                </CardActions>
            ) : null}
        </CenteredPanel>
    );

    const renderEnded = () => (
        <CenteredPanel>
            <Icon name={shipment?.status === 'DELIVERED' ? 'check-circle' : 'alert-triangle'} size={48} color={shipment?.status === 'DELIVERED' ? theme.colors.success : 'red'} />
            <PanelTitle>{t(statusKey(shipment!.status))}</PanelTitle>
            <PrimaryButton onPress={() => dispatch(resetBooking())}>
                <PrimaryButtonText>{t('start_over')}</PrimaryButtonText>
            </PrimaryButton>
        </CenteredPanel>
    );

    const renderPanelContent = () => {
        if (restoring && !shipment) return <CenteredPanel><ActivityIndicator color={theme.colors.primary} /><PanelSubtitle>{t('loading_booking')}</PanelSubtitle></CenteredPanel>;
        switch (phase) {
            case 'INPUT': return renderInput();
            case 'NEEDS_QUOTE': return renderInput();
            case 'AWAITING_OFFERS': return renderWaiting();
            case 'OFFERS': return renderOffers();
            case 'ASSIGNED':
            case 'IN_TRANSIT': return renderActive();
            default: return renderEnded();
        }
    };

    const pin = (p: { lat: number; lng: number } | null) => (p ? { latitude: p.lat, longitude: p.lng } : null);
    const pickupCoord = shipment ? (shipment.pickupLat != null ? { latitude: shipment.pickupLat, longitude: shipment.pickupLng! } : null) : pin(draft.pickupPin);
    const dropoffCoord = shipment ? (shipment.dropoffLat != null ? { latitude: shipment.dropoffLat, longitude: shipment.dropoffLng! } : null) : pin(draft.dropoffPin);

    return (
        <Container>
            <MapView
                provider={PROVIDER_GOOGLE}
                style={{ flex: 1 }}
                initialRegion={{ latitude: 31.5204, longitude: 74.3587, latitudeDelta: 0.15, longitudeDelta: 0.15 }}
                onPress={phase === 'INPUT' || phase === 'NEEDS_QUOTE' ? (e) => {
                    const { latitude, longitude } = e.nativeEvent.coordinate;
                    dispatch(setPin({ which: placing, pin: { lat: latitude, lng: longitude } }));
                    if (placing === 'pickup') setPlacing('dropoff');
                } : undefined}
            >
                {pickupCoord ? <Marker coordinate={pickupCoord} title={t('pickup')} pinColor="green" /> : null}
                {dropoffCoord ? <Marker coordinate={dropoffCoord} title={t('dropoff')} pinColor="red" /> : null}
                {driverLocation ? (
                    <Marker coordinate={{ latitude: driverLocation.lat, longitude: driverLocation.lng }} title={driverName}>
                        <Icon name="truck" type="material" size={32} color={theme.colors.primary} />
                    </Marker>
                ) : null}
            </MapView>

            <Header>
                <AppName>{t('loadify')}</AppName>
                <ProfileButton onPress={() => navigation.navigate('UserProfile')}>
                    <Icon name="user" size={24} color={theme.colors.text} />
                </ProfileButton>
            </Header>

            <PanelContainer>{renderPanelContent()}</PanelContainer>

            {isChatOpen && shipment?.chatId ? (
                <ChatModal
                    isVisible
                    onClose={() => setIsChatOpen(false)}
                    chatId={shipment.chatId}
                    currentUserId={account.id}
                    otherUserName={driverName}
                />
            ) : null}

            {phase === 'DELIVERED' && !reviewSubmitted && shipment?.driver ? (
                <RatingScreen
                    driverName={driverName}
                    onRate={(rating, comment) => { dispatch(submitReview({ rating, comment })); }}
                />
            ) : null}
        </Container>
    );
};

const PinRow = styled(View)`
    flex-direction: row;
    margin-bottom: 4px;
`;
const PinChoice = styled(TouchableOpacity)<{selected: boolean}>`
    flex: 1;
    padding: 10px;
    margin: 0 4px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    border: 2px solid ${props => props.selected ? props.theme.colors.primary : props.theme.colors.border};
    align-items: center;
`;
const PinChoiceText = styled(Text)<{selected: boolean}>`
    color: ${props => props.selected ? props.theme.colors.primary : props.theme.colors.text};
    font-weight: 600;
    font-size: 13px;
`;
const ErrorText = styled(Text)`
    color: #c0392b;
    text-align: center;
    margin-top: 6px;
`;

// Styles
const Container = styled(SafeAreaView)`
  flex: 1;
  background-color: ${props => props.theme.colors.background};
`;

const Header = styled(View)`
  position: absolute;
  top: 50px;
  left: 0;
  right: 0;
  padding: 0 ${props => props.theme.spacing.m}px;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
`;

const AppName = styled(Text)`
  font-size: 24px;
  font-weight: bold;
  color: ${props => props.theme.colors.text};
  text-shadow: 1px 1px 2px rgba(0,0,0,0.3);
`;

const ProfileButton = styled(TouchableOpacity)`
  width: 44px;
  height: 44px;
  border-radius: 22px;
  background-color: rgba(255,255,255,0.8);
  justify-content: center;
  align-items: center;
  elevation: 4;
`;

const PanelContainer = styled(View)`
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    background-color: ${props => props.theme.colors.card};
    border-top-left-radius: ${props => props.theme.borderRadius.xl}px;
    border-top-right-radius: ${props => props.theme.borderRadius.xl}px;
    padding: ${props => props.theme.spacing.m}px;
    padding-bottom: ${props => props.theme.spacing.l}px;
    elevation: 10;
`;

const PanelTitle = styled(Text)`
    font-size: 20px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
    text-align: center;
    margin-bottom: ${props => props.theme.spacing.m}px;
`;
const PanelSubTitle = styled(Text)`
    font-size: 16px;
    font-weight: 600;
    color: ${props => props.theme.colors.text};
    margin-bottom: ${props => props.theme.spacing.s}px;
    margin-top: ${props => props.theme.spacing.m}px;
`;
const PanelSubtitle = styled(Text)`
    font-size: 14px;
    color: ${props => props.theme.colors.textSecondary};
    text-align: center;
    margin-bottom: ${props => props.theme.spacing.m}px;
`;
const LocationInput = styled(TextInput).attrs(props => ({
    placeholderTextColor: props.theme.colors.textSecondary
}))`
    background-color: ${props => props.theme.colors.background};
    padding: 14px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    font-size: 16px;
    color: ${props => props.theme.colors.text};
    margin-bottom: ${props => props.theme.spacing.s}px;
`;
const PrimaryButton = styled(TouchableOpacity)`
    background-color: ${props => props.theme.colors.primary};
    padding: 16px;
    border-radius: ${props => props.theme.borderRadius.m}px;
    align-items: center;
    margin-top: ${props => props.theme.spacing.m}px;
`;
const PrimaryButtonText = styled(Text)`
    color: ${props => props.theme.colors.background};
    font-size: 16px;
    font-weight: bold;
`;
const SecondaryButton = styled(PrimaryButton)`
    background-color: ${props => props.theme.colors.background};
`;
const SecondaryButtonText = styled(PrimaryButtonText)`
    color: ${props => props.theme.colors.text};
`;
const WelcomeText = styled(Text)`
    color: ${props => props.theme.colors.text};
    font-size: 16px;
    text-align: center;
`;
const CenteredPanel = styled(View)`
    align-items: center;
    justify-content: center;
    padding: ${props => props.theme.spacing.m}px;
`;
const VehicleCard = styled.TouchableOpacity<{isSelected: boolean}>`
    border-radius: ${props => props.theme.borderRadius.l}px;
    padding: ${props => props.theme.spacing.s}px;
    align-items: center;
    margin-right: ${props => props.theme.spacing.s}px;
    border: 2px solid ${props => props.isSelected ? props.theme.colors.primary : props.theme.colors.border};
    background-color: ${props => props.isSelected ? props.theme.colors.background : props.theme.colors.card};
`;
const VehicleImage = styled(Image)`
    width: 100px;
    height: 60px;
    resize-mode: contain;
`;
const VehicleName = styled.Text<{isSelected?: boolean; large?: boolean}>`
    color: ${props => props.isSelected ? props.theme.colors.primary : props.theme.colors.text};
    font-weight: bold;
    margin-top: ${props => props.theme.spacing.xs}px;
    font-size: ${props => props.large ? 20 : 14}px;
`;
const DriverCard = styled(View)<{confirmation?: boolean}>`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: ${props => props.theme.spacing.m}px;
    background-color: ${props => props.theme.colors.background};
    border-radius: ${props => props.theme.borderRadius.l}px;
    margin-bottom: ${props => props.theme.spacing.s}px;
    ${props => props.confirmation && `margin-vertical: ${props.theme.spacing.m}px;`}
`;
const DriverInfo = styled(View)`
    flex-direction: row;
    align-items: center;
`;
const Avatar = styled(Image)<{large?: boolean}>`
    width: ${props => props.large ? 80 : 48}px;
    height: ${props => props.large ? 80 : 48}px;
    border-radius: ${props => props.large ? 40 : 24}px;
    margin-right: ${props => props.theme.spacing.m}px;
`;
const DriverName = styled(Text)`
    font-size: 16px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const FareInfo = styled(View)`
    align-items: flex-end;
`;
const FareText = styled(Text)`
    font-size: 18px;
    font-weight: bold;
    color: ${props => props.theme.colors.text};
`;
const EtaText = styled(Text)`
    font-size: 12px;
    color: ${props => props.theme.colors.textSecondary};
`;
const CardActions = styled(View)`
    flex-direction: row;
    margin-top: ${props => props.theme.spacing.m}px;
`;
const ActionButton = styled(TouchableOpacity)<{primary?: boolean}>`
    flex: 1;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    padding: 12px;
    background-color: ${props => props.primary ? props.theme.colors.primary : props.theme.colors.border};
    border-radius: ${props => props.theme.borderRadius.m}px;
    margin: 0 4px;
`;
const ActionButtonText = styled(Text)<{primary?: boolean}>`
    font-weight: bold;
    color: ${props => props.primary ? props.theme.colors.background : props.theme.colors.text};
`;

const OtpCard = styled(View)`
    margin-top: ${props => props.theme.spacing.m}px;
    padding: ${props => props.theme.spacing.m}px;
    background-color: ${props => props.theme.colors.background};
    border-radius: ${props => props.theme.borderRadius.m}px;
    border-width: 1px;
    border-color: ${props => props.theme.colors.border};
    align-items: center;
    width: 100%;
`;

const OtpLabel = styled(Text)`
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: ${props => props.theme.colors.textSecondary};
`;

const OtpCode = styled(Text)`
    font-size: 26px;
    font-weight: bold;
    letter-spacing: 6px;
    color: ${props => props.theme.colors.primary};
    margin: 4px 0;
`;

const OtpInstruction = styled(Text)`
    font-size: 11px;
    color: ${props => props.theme.colors.textSecondary};
    opacity: 0.8;
`;


export default UserHome;
