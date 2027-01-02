import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Local device notifications for new ScoutHub alerts.
class Notifications {
  Notifications(this._preferences);

  final SharedPreferences _preferences;
  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  bool _ready = false;
  static const _seenKey = 'alerts.notified.ids';

  Future<void> init() async {
    const android = AndroidInitializationSettings('@mipmap/ic_launcher');
    const ios = DarwinInitializationSettings(requestAlertPermission: false, requestBadgePermission: false, requestSoundPermission: false);
    const settings = InitializationSettings(android: android, iOS: ios);
    try {
      await _plugin.initialize(settings);
      _ready = true;
    } catch (e) {
      debugPrint('Notifications init failed: $e');
    }
  }

  Future<void> requestPermission() async {
    if (!_ready) return;
    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await android?.requestNotificationsPermission();
    final ios = _plugin.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>();
    await ios?.requestPermissions(alert: true, badge: true, sound: true);
  }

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
    if (fresh.isEmpty) return;

    const androidDetails = AndroidNotificationDetails(
      'scouthub_alerts',
      'Alertes ScoutHub',
      channelDescription: 'Buts, cartons et alertes de joueurs suivis',
      importance: Importance.high,
      priority: Priority.high,
    );
    const details = NotificationDetails(android: androidDetails, iOS: DarwinNotificationDetails());

    // show at most 3 to avoid spam
    for (final a in fresh.take(3)) {
      final id = int.tryParse(a['id']?.toString() ?? '') ?? DateTime.now().millisecondsSinceEpoch % 100000;
      final title = (a['title'] as String?)?.trim().isNotEmpty == true ? a['title'] as String : 'ScoutHub';
      final body = (a['body'] as String?)?.trim() ?? '';
      try {
        await _plugin.show(id, title, body, details, payload: a['payload']?.toString());
      } catch (e) {
        debugPrint('Notification show failed: $e');
      }
    }
  }
}
