import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import '../core/api_client.dart';
import '../core/session.dart';
import 'notifications.dart';

/// Remote push through Firebase Cloud Messaging. The Firebase web client options are passed with
/// `--dart-define=FIREBASE_API_KEY=… --dart-define=FIREBASE_APP_ID=… --dart-define=FIREBASE_MESSAGING_SENDER_ID=… --dart-define=FIREBASE_PROJECT_ID=…`.
/// Without them the app keeps its local notifications only and never touches Firebase.
class PushService {
  PushService(this._api, this._session, this._notifications);

  final ApiClient _api;
  final Session _session;
  final Notifications _notifications;

  static const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const _senderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const _iosBundleId = String.fromEnvironment('FIREBASE_IOS_BUNDLE_ID');

  /// Set when the user taps a notification. The shell reads it and clears it.
  final tapped = ValueNotifier<Map<String, String>?>(null);

  FirebaseMessaging? _messaging;
  bool _ready = false;
  String? _token;

  bool get configured => _apiKey.isNotEmpty && _appId.isNotEmpty && _senderId.isNotEmpty && _projectId.isNotEmpty;

  static String get _platform => defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android';

  Future<void> init() async {
    _notifications.onTap = (data) => _open(data);
    if (!configured) return;
    try {
      await Firebase.initializeApp(options: FirebaseOptions(
        apiKey: _apiKey,
        appId: _appId,
        messagingSenderId: _senderId,
        projectId: _projectId,
        iosBundleId: _iosBundleId.isEmpty ? null : _iosBundleId,
      ));
      final messaging = FirebaseMessaging.instance;
      _messaging = messaging;
      _ready = true;
      await messaging.setForegroundNotificationPresentationOptions(alert: false, badge: false, sound: false);
      await messaging.requestPermission(alert: true, badge: true, sound: true);

      FirebaseMessaging.onMessage.listen((message) {
        final notification = message.notification;
        final title = notification?.title ?? message.data['title']?.toString();
        final body = notification?.body ?? message.data['body']?.toString();
        _notifications.showRemote(title: title, body: body, data: message.data);
      });
      FirebaseMessaging.onMessageOpenedApp.listen((message) => _open(message.data));
      final initial = await messaging.getInitialMessage();
      if (initial != null) _open(initial.data);
      messaging.onTokenRefresh.listen(_refreshToken);
    } catch (e) {
      debugPrint('Push init failed: $e');
      _ready = false;
    }
  }

  /// Registers the current FCM token for the logged-in user (call after login, restore and resume).
  Future<void> sync() async {
    if (!_ready || _session.user == null) return;
    try {
      final token = await _tokenWithRetry();
      if (token == null) {
        await _notifications.setPushActive(false);
        return;
      }
      if (_session.user == null) return;
      final previous = _token;
      _token = token;
      if (previous != null && previous != token) await _unregisterToken(previous);
      await _api.put<Object?>('/push/devices', {'token': token, 'platform': _platform});
      await _notifications.setPushActive(true);
    } catch (e) {
      debugPrint('Push registration failed: $e');
      await _notifications.setPushActive(false);
    }
  }

  /// On iOS the APNs token can arrive a few seconds after launch, which makes the first
  /// getToken() fail. Retry briefly before falling back to local notifications.
  Future<String?> _tokenWithRetry() async {
    final messaging = _messaging;
    if (!_ready || messaging == null) return null;
    for (var attempt = 0; attempt < 4; attempt++) {
      try {
        final token = await messaging.getToken();
        if (token != null && token.isNotEmpty) return token;
      } catch (e) {
        debugPrint('FCM token unavailable (attempt ${attempt + 1}): $e');
      }
      if (attempt < 3) await Future<void>.delayed(const Duration(seconds: 2));
    }
    return null;
  }

  /// Removes this phone's token from the API before the session token is cleared, and drops the
  /// FCM token so the device stops receiving the previous user's notifications.
  Future<void> unregister() async {
    final token = _token ?? await _safeToken();
    _token = null;
    await _notifications.setPushActive(false);
    if (token != null && token.isNotEmpty) await _unregisterToken(token);
    try {
      final messaging = _messaging;
      if (messaging != null) await messaging.deleteToken();
    } catch (e) {
      debugPrint('Push token deletion failed: $e');
    }
  }

  Future<String?> _safeToken() async {
    final messaging = _messaging;
    if (!_ready || messaging == null) return null;
    try {
      return await messaging.getToken();
    } catch (_) {
      return null;
    }
  }

  Future<void> _unregisterToken(String token) async {
    try {
      await _api.delete<Object?>('/push/devices/${Uri.encodeComponent(token)}');
    } catch (e) {
      debugPrint('Push unregister failed: $e');
    }
  }

  Future<void> _refreshToken(String token) async {
    final previous = _token;
    _token = token;
    if (!_ready || _session.user == null) return;
    try {
      if (previous != null && previous != token) await _unregisterToken(previous);
      await _api.put<Object?>('/push/devices', {'token': token, 'platform': _platform});
      await _notifications.setPushActive(true);
    } catch (e) {
      debugPrint('Push token refresh failed: $e');
    }
  }

  void _open(Map<String, dynamic> data) {
    tapped.value = {for (final entry in data.entries) entry.key: entry.value.toString()};
  }
}
