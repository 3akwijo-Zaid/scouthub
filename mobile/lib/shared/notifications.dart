import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Local device notifications for new ScoutHub alerts, and foreground display of remote pushes.
class Notifications {
  Notifications(this._preferences);

  final SharedPreferences _preferences;
  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  bool _ready = false;
  static const _seenKey = 'alerts.notified.ids';
  static const _pushActiveKey = 'push.active';
  static const _channelId = 'scouthub_alerts';
  static const _channelName = 'Alertes ScoutHub';
  static const _channelDescription = 'Buts, cartons et alertes de joueurs suivis';

  static const _androidDetails = AndroidNotificationDetails(
    _channelId,
    _channelName,
    channelDescription: _channelDescription,
    importance: Importance.high,
    priority: Priority.high,
  );
  static const _details = NotificationDetails(android: _androidDetails, iOS: DarwinNotificationDetails());

  void Function(Map<String, String> data)? _onTap;
  String? _pendingPayload;

  /// Set when the app can route the tap (the push service); a tap received before that is kept.
  set onTap(void Function(Map<String, String> data)? handler) {
    _onTap = handler;
    final pending = _pendingPayload;
    if (handler != null && pending != null) {
      _pendingPayload = null;
      _tap(pending);
    }
  }

  Future<void> init() async {
    const android = AndroidInitializationSettings('@mipmap/ic_launcher');
    const ios = DarwinInitializationSettings(requestAlertPermission: false, requestBadgePermission: false, requestSoundPermission: false);
    const settings = InitializationSettings(android: android, iOS: ios);
    try {
      await _plugin.initialize(settings, onDidReceiveNotificationResponse: (response) => _tap(response.payload));
      final androidPlugin = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      await androidPlugin?.createNotificationChannel(const AndroidNotificationChannel(
        _channelId,
        _channelName,
        description: _channelDescription,
        importance: Importance.high,
      ));
      _ready = true;
      final launch = await _plugin.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp ?? false) _tap(launch?.notificationResponse?.payload);
    } catch (e) {
      debugPrint('Notifications init failed: $e');
    }
  }

  /// Notification payloads are JSON objects carrying matchId / playerId / alertId.
  void _tap(String? payload) {
    final data = _decodePayload(payload);
    if (data == null) return;
    final handler = _onTap;
    if (handler == null) {
      _pendingPayload = payload;
    } else {
      handler(data);
    }
  }

  static Map<String, String>? _decodePayload(String? payload) {
    if (payload == null || payload.isEmpty) return null;
    try {
      final decoded = jsonDecode(payload);
      if (decoded is! Map) return null;
      return {
        for (final entry in decoded.entries)
          if (entry.value != null) entry.key.toString(): entry.value.toString(),
      };
    } catch (_) {
      return null;
    }
  }

  Future<void> requestPermission() async {
    if (!_ready) return;
    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await android?.requestNotificationsPermission();
    final ios = _plugin.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>();
    await ios?.requestPermissions(alert: true, badge: true, sound: true);
  }

  /// Set once the phone has a working remote push registration. The fetched alerts then stop
  /// showing a second local notification: the FCM message already does.
  Future<void> setPushActive(bool active) => _preferences.setBool(_pushActiveKey, active);

  Future<void> notifyNewAlerts(List<Map<String, Object?>> alerts) async {
    if (!_ready || alerts.isEmpty) return;
    final stored = _preferences.getStringList(_seenKey);
    // First run: seed existing alerts as seen to avoid spamming old unread alerts.
    if (stored == null) {
      final seed = <String>[
        for (final a in alerts)
          if (a['id'] != null) a['id'].toString(),
      ];
      await _preferences.setStringList(_seenKey, seed.take(200).toList());
      return;
    }
    final seen = stored.toSet();
    final fresh = <Map<String, Object?>>[];
    for (final a in alerts) {
      final id = a['id']?.toString();
      if (id == null || seen.contains(id)) continue;
      seen.add(id);
      fresh.add(a);
    }
    // keep only recent ids
    final trimmed = seen.toList();
    if (trimmed.length > 200) trimmed.removeRange(0, trimmed.length - 200);
    await _preferences.setStringList(_seenKey, trimmed);
    if (fresh.isEmpty || _preferences.getBool(_pushActiveKey) == true) return;

    // show at most 3 to avoid spam
    for (final a in fresh.take(3)) {
      final id = int.tryParse(a['id']?.toString() ?? '') ?? DateTime.now().millisecondsSinceEpoch % 100000;
      final title = (a['title'] as String?)?.trim().isNotEmpty == true ? a['title'] as String : 'ScoutHub';
      final body = (a['body'] as String?)?.trim() ?? '';
      try {
        await _plugin.show(id, title, body, _details, payload: a['payload']?.toString());
      } catch (e) {
        debugPrint('Notification show failed: $e');
      }
    }
  }

  /// Shows a remote FCM message while the app is in the foreground (the OS shows it otherwise).
  Future<void> showRemote({String? title, String? body, Map<String, dynamic> data = const {}}) async {
    if (!_ready) return;
    final alertId = data['alertId']?.toString();
    if (alertId != null && alertId.isNotEmpty) {
      final seen = (_preferences.getStringList(_seenKey) ?? const <String>[]).toSet()..add(alertId);
      final trimmed = seen.toList();
      if (trimmed.length > 200) trimmed.removeRange(0, trimmed.length - 200);
      await _preferences.setStringList(_seenKey, trimmed);
    }
    final id = int.tryParse(alertId ?? '') ?? DateTime.now().millisecondsSinceEpoch % 100000;
    final shownTitle = (title != null && title.trim().isNotEmpty) ? title.trim() : 'ScoutHub';
    final payload = jsonEncode({
      for (final entry in data.entries)
        if (entry.value != null && '${entry.value}'.isNotEmpty) entry.key: '${entry.value}',
    });
    try {
      await _plugin.show(id, shownTitle, body?.trim() ?? '', _details, payload: payload);
    } catch (e) {
      debugPrint('Notification show failed: $e');
    }
  }
}
