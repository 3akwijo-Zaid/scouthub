import 'package:flutter/foundation.dart';

import '../../core/api_client.dart';
import '../../core/models.dart';

/// Players the user follows, and his alerts. Shared by every page that shows a "follow" button.
class Watchlist extends ChangeNotifier {
  Watchlist(this._api);

  final ApiClient _api;

  List<WatchItem>? items;
  List<AlertItem> alerts = const [];
  final _busy = <int>{};

  int get unread => alerts.where((a) => !a.read).length;
  bool follows(int playerId) => items?.any((i) => i.playerId == playerId) ?? false;
  bool busy(int playerId) => _busy.contains(playerId);

  Future<void> load() async {
    final results = await Future.wait([_api.get<List<dynamic>>('/watchlist'), _api.get<Json>('/alerts', query: {'page': 0, 'size': 30})]);
    items = [for (final i in results[0] as List) WatchItem.fromJson(i as Json)];
    alerts = [for (final a in (results[1] as Json)['content'] as List) AlertItem.fromJson(a as Json)];
    notifyListeners();
  }

  void clear() {
    items = null;
    alerts = const [];
    notifyListeners();
  }

  /// Follows or stops following. Throws [ApiError] when the server did not take it.
  Future<void> toggle(int playerId) => _change(playerId, follow: !follows(playerId));

  Future<void> follow(int playerId) async {
    if (!follows(playerId)) await _change(playerId, follow: true);
  }

  Future<void> _change(int playerId, {required bool follow}) async {
    if (!_busy.add(playerId)) return;
    notifyListeners();
    try {
      if (follow) {
        await _api.put<Object?>('/watchlist/$playerId', const <String, Object?>{});
      } else {
        await _api.delete<Object?>('/watchlist/$playerId');
      }
      items = [for (final i in await _api.get<List<dynamic>>('/watchlist')) WatchItem.fromJson(i as Json)];
    } finally {
      _busy.remove(playerId);
      notifyListeners();
    }
  }

  Future<void> read(AlertItem alert) async {
    if (alert.read) return;
    alerts = [for (final a in alerts) a.id == alert.id ? a.asRead() : a];
    notifyListeners();
    await _api.post<Object?>('/alerts/${alert.id}/read');
  }
}
