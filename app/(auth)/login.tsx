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
import { Card } from '@/ui';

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
    <SafeAreaView className="flex-1 bg-slate-950">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Branded Header */}
          <View className="items-center mb-8">
            <Image
              source={require('../../assets/images/logo.png')}
              style={{ width: 72, height: 72, marginBottom: 16 }}
              accessibilityLabel="Logo Iriscore"
            />
            <Text className="text-3xl font-bold text-slate-50 tracking-tight">
              Iriscore
            </Text>
            <Text className="text-sm font-medium text-slate-400 mt-1.5 text-center">
              Football · Cyclisme · Échecs — 100 % Natif
            </Text>
          </View>

          {/* Info Banner when Supabase is not configured */}
          {!isSupabaseConfigured && (
            <View className="flex-row items-start bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 mb-5">
              <Info size={18} color="#FBBF24" style={{ marginTop: 2, marginRight: 10 }} />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-amber-300 mb-1">
                  Configuration Supabase manquante
                </Text>
                <Text className="text-xs text-amber-200/80 leading-relaxed">
                  Le fichier .env n’est pas encore configuré (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY). Tu peux tout de même explorer l’application en mode aperçu.
                </Text>
              </View>
            </View>
          )}

          {/* Login Form Card */}
          <Card className="mb-5">
            <Text className="text-lg font-semibold text-slate-100 mb-1">
              Connexion par lien magique
            </Text>
            <Text className="text-xs text-slate-400 mb-5">
              Synchronise tes favoris, règles d’alertes et préférences Sans Spoiler.
            </Text>

            {/* Invite Code */}
            <View className="mb-4">
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Code d'invitation (optionnel si déjà inscrit)
              </Text>
              <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5">
                <KeyRound size={18} color="#64748B" style={{ marginRight: 10 }} />
                <TextInput
                  value={inviteCode}
                  onChangeText={(text) => setInviteCode(text.toUpperCase())}
                  placeholder="EX: AMIS2026"
                  placeholderTextColor="#475569"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  className="flex-1 text-slate-100 text-sm font-medium"
                />
              </View>
            </View>

            {/* Display Name */}
            <View className="mb-4">
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Prénom / Pseudo (optionnel)
              </Text>
              <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5">
                <User size={18} color="#64748B" style={{ marginRight: 10 }} />
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Ton prénom ou pseudo"
                  placeholderTextColor="#475569"
                  autoCapitalize="words"
                  className="flex-1 text-slate-100 text-sm"
                />
              </View>
            </View>

            {/* Email */}
            <View className="mb-5">
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Adresse e-mail *
              </Text>
              <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5">
                <Mail size={18} color="#64748B" style={{ marginRight: 10 }} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="prenom@exemple.fr"
                  placeholderTextColor="#475569"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="flex-1 text-slate-100 text-sm"
                />
              </View>
            </View>

            {/* Error Banner */}
            {errorMsg && (
              <View className="flex-row items-center bg-red-500/10 border border-red-500/30 rounded-xl p-3 mb-4">
                <AlertCircle size={16} color="#F87171" style={{ marginRight: 8 }} />
                <Text className="flex-1 text-xs font-medium text-red-300">
                  {errorMsg}
                </Text>
              </View>
            )}

            {/* Success Banner */}
            {successMsg && (
              <View className="flex-row items-center bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 mb-4">
                <CheckCircle2 size={16} color="#34D399" style={{ marginRight: 8 }} />
                <Text className="flex-1 text-xs font-medium text-emerald-300">
                  {successMsg}
                </Text>
              </View>
            )}

            {/* Submit Button */}
            <Pressable
              onPress={handleSendMagicLink}
              disabled={isSubmitting || !isSupabaseConfigured}
              style={({ pressed }) => [
                pressed ? { opacity: 0.85 } : undefined,
                isSubmitting || !isSupabaseConfigured ? { opacity: 0.5 } : undefined,
              ]}
              className="bg-blue-600 rounded-xl py-3.5 items-center justify-center flex-row"
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text className="text-sm font-semibold text-white">
                    Envoi en cours...
                  </Text>
                </>
              ) : (
                <Text className="text-sm font-semibold text-white">
                  Recevoir un lien magique
                </Text>
              )}
            </Pressable>
          </Card>

          {/* Guest Mode Secondary Button */}
          <Pressable
            onPress={continueAsGuest}
            style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
            className="bg-slate-900 border border-slate-800 rounded-xl py-3.5 items-center justify-center"
          >
            <Text className="text-sm font-medium text-slate-300">
              Continuer en mode aperçu (sans compte)
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
