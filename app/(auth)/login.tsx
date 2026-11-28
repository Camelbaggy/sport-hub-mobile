import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Info, KeyRound, Mail, User } from 'lucide-react-native';

import { useAuth } from '@/store';
import { Card, COLORS, RADIUS } from '@/ui';

export default function LoginScreen() {
  const { sendMagicLink, continueAsGuest, isSupabaseConfigured } = useAuth();

  const [inviteCode, setInviteCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSendMagicLink = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      setErrorMsg('Veuillez saisir votre adresse e-mail.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await sendMagicLink({
        email: email.trim(),
        inviteCode: inviteCode.trim() ? inviteCode.trim().toUpperCase() : undefined,
        displayName: displayName.trim() || undefined,
      });

      if (error) {
        setErrorMsg(error);
      } else {
        setSuccessMsg('Lien envoyé ! Vérifie ta boîte mail sur ce téléphone.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Branded Header */}
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <Image
              source={require('../../assets/images/logo.png')}
              style={{ width: 68, height: 68, marginBottom: 14, borderRadius: 16 }}
              accessibilityLabel="Logo Iriscore"
            />
            <Text
              style={{
                fontSize: 28,
                fontWeight: '800',
                color: COLORS.text,
                letterSpacing: -0.5,
              }}
            >
              Iriscore
            </Text>
            <Text
              style={{
                fontSize: 13,
                fontWeight: '500',
                color: COLORS.textMuted,
                marginTop: 4,
                textAlign: 'center',
              }}
            >
              Football · Cyclisme · Échecs — 100 % Natif
            </Text>
          </View>

          {/* Info Banner when Supabase is not configured */}
          {!isSupabaseConfigured && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                backgroundColor: COLORS.warnSoft,
                borderWidth: 1,
                borderColor: 'rgba(245, 158, 11, 0.35)',
                borderRadius: RADIUS.tile,
                padding: 12,
                marginBottom: 16,
              }}
            >
              <Info size={16} color={COLORS.warnText} style={{ marginTop: 2, marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    color: COLORS.warnText,
                    marginBottom: 3,
                  }}
                >
                  Configuration Supabase manquante
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    color: COLORS.textSecondary,
                    lineHeight: 17,
                  }}
                >
                  Le fichier .env n’est pas encore configuré (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY). Tu peux tout de même explorer l’application en mode aperçu.
                </Text>
              </View>
            </View>
          )}

          {/* Login Form Card */}
          <Card style={{ marginBottom: 14 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: COLORS.text,
                marginBottom: 3,
              }}
            >
              Connexion par lien magique
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: COLORS.textMuted,
                marginBottom: 18,
                lineHeight: 17,
              }}
            >
              Synchronise tes favoris, règles d’alertes et préférences Sans Spoiler.
            </Text>

            {/* Invite Code */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  color: COLORS.textMuted,
                  marginBottom: 6,
                }}
              >
                Code d'invitation (optionnel si déjà inscrit)
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: COLORS.surfaceInset,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  minHeight: 44,
                }}
              >
                <KeyRound size={16} color={COLORS.placeholder} style={{ marginRight: 10 }} />
                <TextInput
                  value={inviteCode}
                  onChangeText={(text) => setInviteCode(text.toUpperCase())}
                  placeholder="EX: AMIS2026"
                  placeholderTextColor={COLORS.placeholder}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    color: COLORS.text,
                    fontSize: 14,
                    fontWeight: '600',
                    paddingVertical: 10,
                  }}
                />
              </View>
            </View>

            {/* Display Name */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  color: COLORS.textMuted,
                  marginBottom: 6,
                }}
              >
                Prénom / Pseudo (optionnel)
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: COLORS.surfaceInset,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  minHeight: 44,
                }}
              >
                <User size={16} color={COLORS.placeholder} style={{ marginRight: 10 }} />
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Ton prénom ou pseudo"
                  placeholderTextColor={COLORS.placeholder}
                  autoCapitalize="words"
                  style={{
                    flex: 1,
                    color: COLORS.text,
                    fontSize: 14,
                    paddingVertical: 10,
                  }}
                />
              </View>
            </View>

            {/* Email */}
            <View style={{ marginBottom: 18 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  color: COLORS.textMuted,
                  marginBottom: 6,
                }}
              >
                Adresse e-mail *
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: COLORS.surfaceInset,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  minHeight: 44,
                }}
              >
                <Mail size={16} color={COLORS.placeholder} style={{ marginRight: 10 }} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="prenom@exemple.fr"
                  placeholderTextColor={COLORS.placeholder}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    color: COLORS.text,
                    fontSize: 14,
                    paddingVertical: 10,
                  }}
                />
              </View>
            </View>

            {/* Error Banner */}
            {errorMsg && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: COLORS.lossSoft,
                  borderWidth: 1,
                  borderColor: COLORS.liveBorder,
                  borderRadius: RADIUS.md,
                  padding: 10,
                  marginBottom: 14,
                }}
              >
                <AlertCircle size={15} color={COLORS.lossText} style={{ marginRight: 8 }} />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: '600',
                    color: COLORS.liveText,
                  }}
                >
                  {errorMsg}
                </Text>
              </View>
            )}

            {/* Success Banner */}
            {successMsg && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: COLORS.winSoft,
                  borderWidth: 1,
                  borderColor: 'rgba(16, 185, 129, 0.38)',
                  borderRadius: RADIUS.md,
                  padding: 10,
                  marginBottom: 14,
                }}
              >
                <CheckCircle2 size={15} color={COLORS.winText} style={{ marginRight: 8 }} />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: '600',
                    color: COLORS.winText,
                  }}
                >
                  {successMsg}
                </Text>
              </View>
            )}

            {/* Submit Button */}
            <Pressable
              onPress={handleSendMagicLink}
              disabled={isSubmitting || !isSupabaseConfigured}
              style={({ pressed }) => ({
                backgroundColor: COLORS.primary,
                borderRadius: RADIUS.md,
                minHeight: 46,
                paddingVertical: 12,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                opacity:
                  isSubmitting || !isSupabaseConfigured
                    ? 0.45
                    : pressed
                      ? 0.85
                      : 1,
              })}
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator
                    size="small"
                    color={COLORS.onBright}
                    style={{ marginRight: 8 }}
                  />
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '700',
                      color: COLORS.onBright,
                    }}
                  >
                    Envoi en cours...
                  </Text>
                </>
              ) : (
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '700',
                    color: COLORS.onBright,
                  }}
                >
                  Recevoir un lien magique
                </Text>
              )}
            </Pressable>
          </Card>

          {/* Guest Mode Secondary Button */}
          <Pressable
            onPress={continueAsGuest}
            style={({ pressed }) => ({
              backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
              borderWidth: 1,
              borderColor: COLORS.border,
              borderRadius: RADIUS.md,
              minHeight: 46,
              paddingVertical: 12,
              alignItems: 'center',
              justifyContent: 'center',
            })}
          >
            <Text
              style={{
                fontSize: 13.5,
                fontWeight: '600',
                color: COLORS.textSecondary,
              }}
            >
              Continuer en mode aperçu (sans compte)
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
