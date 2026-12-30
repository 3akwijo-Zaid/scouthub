import 'package:flutter/widgets.dart';

import '../core/api_client.dart';
import '../core/outbox.dart';
import '../core/session.dart';
import '../features/requests/requests.dart';
import '../features/watchlist/watchlist.dart';
import 'halftone.dart';
import 'tilt.dart';

/// What every page may need, given once by main.dart (and by the tests).
class Services extends InheritedWidget {
  const Services({
    super.key, required this.api, required this.session, required this.outbox, required this.watchlist, required this.requests, required this.pictures,
    required this.tilt, required super.child,
  });

  final ApiClient api;
  final Session session;
  final Outbox outbox;
  final Watchlist watchlist;
  final Requests requests;
  final Pictures pictures;
  final Tilt tilt;

  /// The objects never change: reading them does not subscribe the caller.
  static Services of(BuildContext context) => context.getInheritedWidgetOfExactType<Services>()!;

  @override
  bool updateShouldNotify(Services oldWidget) => false;
}
