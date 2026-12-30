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
    final results = await Future.wait([_api.kept<List<dynamic>>('/watchlist'), _api.kept<Json>('/alerts', query: {'page': 0, 'size': 30})]);
    _read(results[0] as List);
    alerts = [for (final a in (results[1] as Json)['content'] as List) AlertItem.fromJson(a as Json)];
    notifyListeners();
  }

  void _read(List<dynamic> answer) {
    items = [for (final i in answer) WatchItem.fromJson(i as Json)];
    _api.pocket?.know([for (final i in answer) {...i as Json, 'id': i['playerId']}]);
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
      _read(await _api.kept<List<dynamic>>('/watchlist'));
    } finally {
      _busy.remove(playerId);
      notifyListeners();
    }
  }

  /// Changes what the club decided about a followed player. Shown at once, taken back when the server refuses.
  Future<void> update(WatchItem item, {Stage? status, Priority? priority, String? note}) async {
    final next = item.changed(status: status, priority: priority, note: note);
    _replace(next);
    try {
      await _api.patch<Object?>('/watchlist/${item.playerId}', {'status': ?status?.code, 'priority': ?priority?.code, 'note': ?note?.trim()});
    } on ApiError {
      _replace(item);
      rethrow;
    }
  }

  void _replace(WatchItem item) {
    items = [for (final i in items ?? const <WatchItem>[]) i.playerId == item.playerId ? item : i];
    notifyListeners();
  }

  Future<void> read(AlertItem alert) async {
    if (alert.read) return;
    alerts = [for (final a in alerts) a.id == alert.id ? a.asRead() : a];
    notifyListeners();
    await _api.post<Object?>('/alerts/${alert.id}/read');
  }
}
