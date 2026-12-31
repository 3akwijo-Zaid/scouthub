import '../../core/api_client.dart';
import '../../core/models.dart';

/// Everything on the page of a player.
typedef PlayerFile = ({Player player, List<SeasonLine> seasons, String? currentSeason, String? statsSeason, TwinResult? twins, List<Observation> observations, PlayerMarks marks});

/// From this age on, a player is looked at for the one who comes after him.
const starAge = 24;

/// Who plays like him at another club. For an established player, his heir: 21 at most and not yet famous; without one, his
/// closest player of any age. The player page and the twin page ask the same thing, so that the phone keeps it once.
Future<TwinResult> loadTwin(ApiClient api, Player player) async {
  Future<TwinResult> ask(Map<String, Object?> filters) async => TwinResult.fromJson(await api.kept<Json>('/twins/players/${player.id}', query: {'limit': 1, 'excludeOwnClub': true, ...filters}));
  if ((player.age ?? 0) >= starAge) {
    final heir = await ask({'maxAge': 21, 'maxValue': 40000000, 'unknownValue': true});
    if (heir.twin != null) return heir;
  }
  return ask(const {});
}

/// Is this twin the one who comes after him?
bool isHeir(TwinResult result) => (result.target.age ?? 0) >= starAge && (result.twin?.player.age ?? 99) <= 21;

Future<PlayerFile> loadPlayer(ApiClient api, int id) async {
  // the page lives without its extras: no twin for goalkeepers, no season before the update
  Future<T?> extra<T>(Future<T> work) async {
    try {
      return await work;
    } on ApiError {
      return null;
    }
  }

  final player = api.kept<Json>('/players/$id'), seasons = extra(api.kept<Json>('/players/$id/seasons'));
  final seen = extra(api.kept<Json>('/observations', query: {'playerId': id, 'size': 10}));
  final marks = extra(api.kept<Json>('/observations/marks', query: {'playerId': id}));
  final found = await player, twins = extra(loadTwin(api, Player.fromJson(found)));
  api.pocket?.know([found]);
  final history = await seasons, current = history?['currentSeason'] as String?;
  final lines = [for (final s in history?['seasons'] as List? ?? const []) SeasonLine.fromJson(s as Json)];
  return (
    player: Player.fromJson(found),
    seasons: lines,
    currentSeason: current,
    statsSeason: history?['statsSeason'] as String?,
    twins: await twins,
    observations: [for (final o in (await seen)?['content'] as List? ?? const []) Observation.fromJson(o as Json)],
    marks: PlayerMarks.fromJson(await marks ?? const {}),
  );
}
