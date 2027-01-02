import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'core/api_client.dart';
import 'core/outbox.dart';
import 'core/pocket.dart';
import 'core/session.dart';
import 'features/requests/requests.dart';
import 'features/watchlist/watchlist.dart';
import 'shared/halftone.dart';
import 'shared/notifications.dart';
import 'shared/push.dart';
import 'shared/services.dart';
import 'shared/tilt.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.light);
  final preferences = await SharedPreferences.getInstance(), documents = await getApplicationDocumentsDirectory();
  final notifications = Notifications(preferences);
  await notifications.init();
  await notifications.requestPermission();
  final api = ApiClient(preferences, pocket: Pocket(documents));
  final session = Session(api, SecureVault());
  await session.restore();
  final outbox = Outbox(api, preferences, () async => documents);
  final watchlist = Watchlist(api, notifications), requests = Requests(api), pictures = Pictures(api), tilt = Tilt();
  final push = PushService(api, session, notifications);
  await push.init();
  session.beforeLogout = push.unregister;
  runApp(ScoutHubApp(
    push: push,
    services: (child) => Services(api: api, session: session, outbox: outbox, watchlist: watchlist, requests: requests, pictures: pictures, tilt: tilt, notifications: notifications, child: child),
  ));
}
