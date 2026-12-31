import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'core/api_client.dart';
import 'core/models.dart';
import 'features/auth/login_page.dart';
import 'features/clubs/club_eleven_page.dart';
import 'features/clubs/club_page.dart';
import 'features/clubs/clubs_page.dart';
import 'features/duel/duel_page.dart';
import 'features/eleven/eleven_page.dart';
import 'features/galaxy/galaxy_page.dart';
import 'features/glossary/glossary_page.dart';
import 'features/heirs/heirs_page.dart';
import 'features/matches/matches_page.dart';
import 'features/matches/moments.dart';
import 'features/mission/mission_page.dart';
import 'features/observations/notebook_page.dart';
import 'features/observations/observe_page.dart';
import 'features/players/player_file.dart';
import 'features/players/player_page.dart';
import 'features/players/players_page.dart';
import 'features/profile/profile_page.dart';
import 'features/reports/copilot_page.dart';
import 'features/reports/report_page.dart';
import 'features/reports/reports_page.dart';
import 'features/talents/talents_page.dart';
import 'features/transfer/transfer_page.dart';
import 'features/twins/twin_page.dart';
import 'features/watchlist/watchlist_page.dart';
import 'shared/flight.dart';
import 'shared/ground.dart';
import 'shared/services.dart';
import 'shared/theme.dart';
import 'shared/tilt.dart';
import 'shared/widgets.dart';


GoRouter buildRouter(Services Function() services, {String start = '/'}) {
  final session = services().session;
  return GoRouter(
    initialLocation: start,
    refreshListenable: session,
    redirect: (_, state) {
      final atLogin = state.matchedLocation == '/connexion';
      if (!session.loggedIn) return atLogin ? null : '/connexion';
      return atLogin ? '/' : null;
    },
    routes: [
      GoRoute(path: '/connexion', pageBuilder: (_, state) => _stripes(state, const Ground(child: LoginPage()))),
      StatefulShellRoute.indexedStack(
        pageBuilder: (_, state, shell) => _stripes(state, Ground(child: MomentsWatch(child: Shell(shell: shell)))),
        branches: [
          for (final (path, page) in [('/', const TalentsPage()), ('/matchs', const MatchesPage()), ('/suivis', const WatchlistPage()), ('/carnet', const NotebookPage()), ('/joueurs', const PlayersPage())])
            StatefulShellBranch(routes: [GoRoute(path: path, builder: (_, _) => page)]),
        ],
      ),
      GoRoute(
        path: '/joueurs/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) {
          final id = int.parse(state.pathParameters['id']!);
          return _stripes(state, Ground(child: PlayerPage(key: ValueKey(id), id: id, opening: state.extra as Opening?)));
        },
      ),
      GoRoute(
        path: '/joueurs/:id/twin',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: TwinPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/transfert',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: TransferPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/duel',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: DuelPage(id: int.parse(state.pathParameters['id']!), against: int.tryParse(state.uri.queryParameters['contre'] ?? '')))),
      ),
      GoRoute(path: '/clubs', pageBuilder: (_, state) => _stripes(state, const Ground(child: ClubsPage()))),
      GoRoute(
        path: '/clubs/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/clubs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: ClubPage(id: int.parse(state.pathParameters['id']!), name: state.uri.queryParameters['nom'] ?? 'Club'))),
      ),
      GoRoute(
        path: '/clubs/:id/onze',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/clubs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: ClubElevenPage(id: int.parse(state.pathParameters['id']!), name: state.uri.queryParameters['nom'] ?? 'Le onze'))),
      ),
      GoRoute(path: '/glossaire', pageBuilder: (_, state) => _stripes(state, const Ground(child: GlossaryPage()))),
      GoRoute(
        path: '/joueurs/:id/remplacer',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: MissionPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(path: '/galaxy', pageBuilder: (_, state) => _stripes(state, Ground(child: GalaxyPage(player: int.tryParse(state.uri.queryParameters['joueur'] ?? ''))))),
      GoRoute(path: '/onze', pageBuilder: (_, state) => _stripes(state, const Ground(child: ElevenPage()))),
      GoRoute(
        path: '/releve',
        pageBuilder: (_, state) => _stripes(state, Ground(child: HeirsPage(player: int.tryParse(state.uri.queryParameters['joueur'] ?? state.uri.queryParameters['player'] ?? '')))),
      ),
      GoRoute(
        path: '/copilot',
        pageBuilder: (_, state) {
          final q = state.uri.queryParameters;
          return _stripes(
            state,
            Ground(
              child: CopilotPage(
                reports: q['rapports'] != null,
                reportId: int.tryParse(q['rapport'] ?? ''),
                write: q.containsKey('ecrire'),
                playerId: int.tryParse(q['player'] ?? q['joueur'] ?? ''),
                modele: q['modele'],
                editingId: int.tryParse(q['modifier'] ?? ''),
              ),
            ),
          );
        },
      ),
      GoRoute(path: '/rapports', pageBuilder: (_, state) => _stripes(state, const Ground(child: ReportsPage()))),
      GoRoute(
        path: '/rapports/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/rapports' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: ReportPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/rapports',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(
          state,
          Ground(child: ReportsPage(playerId: int.parse(state.pathParameters['id']!), playerName: state.uri.queryParameters['nom'])),
        ),
      ),
      GoRoute(
        path: '/observer',
        pageBuilder: (_, state) => _stripes(
          state,
          Ground(child: switch (state.extra) { final Player p => ObservePage(player: p), final ObservationRequest r => ObservePage(player: r.player, request: r), _ => const ObservePage() }),
        ),
      ),
      GoRoute(path: '/profil', pageBuilder: (_, state) => _stripes(state, const Ground(child: ProfilePage()))),
    ],
  );
}

/// Pages arrive by the mown stripes of a pitch, one after the other.
Page<void> _stripes(GoRouterState state, Widget child) => CustomTransitionPage(
  key: state.pageKey,
  transitionDuration: const Duration(milliseconds: 460),
  reverseTransitionDuration: const Duration(milliseconds: 300),
  child: child,
  transitionsBuilder: (context, animation, _, child) {
    if (calm(context)) return FadeTransition(opacity: animation, child: child);
    return AnimatedBuilder(animation: animation, child: child, builder: (_, child) => animation.isCompleted ? child! : ClipPath(clipper: _Stripes(animation.value), child: child));
  },
);

class _Stripes extends CustomClipper<Path> {
  const _Stripes(this.t);

  final double t;

  @override
  Path getClip(Size size) {
    const count = 6;
    final path = Path(), width = size.width / count;
    for (var i = 0; i < count; i++) {
      final own = Curves.easeInOutCubic.transform((t * 1.6 - i * 0.12).clamp(0, 1)), height = size.height * own;
      path.addRect(Rect.fromLTWH(i * width - 0.5, i.isEven ? 0 : size.height - height, width + 1, height));
    }
    return path;
  }

  @override
  bool shouldReclip(_Stripes old) => old.t != t;
}

/// The four places of the app, and the button that matters at the ground in the middle.
class Shell extends StatelessWidget {
  const Shell({super.key, required this.shell});

  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    return Scaffold(
      body: Stack(
        children: [
          shell,
          // the account, above every tab
          SafeArea(
            child: Align(
              alignment: Alignment.topRight,
              child: Padding(padding: const EdgeInsets.fromLTRB(0, 4, 12, 0), child: _account(context, services.session.user?.name ?? '')),
            ),
          ),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(color: Night.bg, border: Border(top: BorderSide(color: Night.line.withValues(alpha: 0.16)))),
        child: SafeArea(
          top: false,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const OfflineNote(),
              SizedBox(
                height: 68,
                child: Row(
                  children: [
                    _tab(0, 'Talents', const Icon(Icons.local_fire_department_rounded)),
                    _tab(1, 'Matchs', const Icon(Icons.sports_soccer_rounded)),
                    Expanded(
                      child: Center(
                        child: IconButton(
                          tooltip: 'Observer un joueur',
                          onPressed: () => context.push('/observer'),
                          style: IconButton.styleFrom(backgroundColor: Night.accent, foregroundColor: Night.bg, fixedSize: const Size(56, 56)),
                          icon: const Icon(Icons.add_rounded, size: 32),
                        ),
                      ),
                    ),
                    ListenableBuilder(
                      listenable: services.watchlist,
                      builder: (_, _) => _tab(2, 'Suivis', Badge(isLabelVisible: services.watchlist.unread > 0, label: Text('${services.watchlist.unread}'), backgroundColor: Night.accent, textColor: Night.bg, child: const Icon(Icons.notifications_rounded))),
                    ),
                    ListenableBuilder(
                      listenable: Listenable.merge([services.outbox, services.requests]),
                      builder: (_, _) {
                        // what is stuck in the phone matters more than what is still to be seen
                        final waiting = services.outbox.waiting.length, toSee = services.requests.toSee.length;
                        return _tab(3, 'Carnet', Badge(isLabelVisible: waiting + toSee > 0, label: Text('${waiting > 0 ? waiting : toSee}'), backgroundColor: waiting > 0 ? Night.warn : Night.accent, textColor: Night.bg, child: const Icon(Icons.menu_book_rounded)));
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _account(BuildContext context, String name) => IconButton(
    tooltip: 'Mon profil',
    onPressed: () => context.push('/profil'),
    style: IconButton.styleFrom(backgroundColor: Night.raised, fixedSize: const Size(46, 46)),
    icon: Text(name.isEmpty ? '?' : name[0].toUpperCase(), style: type(17, weight: 800)),
  );

  Widget _tab(int index, String label, Widget icon) {
    final on = shell.currentIndex == index, color = on ? Night.accent : Night.muted;
    return Expanded(
      child: Semantics(
        button: true,
        selected: on,
        label: label,
        excludeSemantics: true,
        child: InkResponse(
          onTap: () => shell.goBranch(index, initialLocation: on),
          radius: 44,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              IconTheme(data: IconThemeData(color: color, size: 26), child: icon),
              const SizedBox(height: 3),
              TweenAnimationBuilder<double>(
                tween: Tween(end: on ? 112 : 88),
                duration: const Duration(milliseconds: 280),
                curve: Curves.easeOutBack,
                builder: (_, width, _) => Text(label, maxLines: 1, style: type(12.5, weight: on ? 800 : 600, width: width.clamp(62, 125), color: color)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The app without its start-up, so that tests can build it.
class ScoutHubApp extends StatefulWidget {
  const ScoutHubApp({super.key, required this.services, this.start = '/'});

  /// Wraps the given widget with what the pages need.
  final Services Function(Widget child) services;
  final String start;

  @override
  State<ScoutHubApp> createState() => _ScoutHubAppState();
}

class _ScoutHubAppState extends State<ScoutHubApp> {
  late final Services _services = widget.services(const SizedBox());
  late final _router = buildRouter(() => _services, start: widget.start);
  late final AppLifecycleListener _life;

  @override
  void initState() {
    super.initState();
    _services.session.addListener(_userChanged);
    _services.outbox.addListener(_answered);
    _userChanged();
    _services.tilt.start();
    _life = AppLifecycleListener(
      onResume: () {
        _services.tilt.start();
        _services.outbox.flush(); // back from the tunnel of the stadium
        if (_services.session.user != null) _services.watchlist.load().catchError((Object _) {}); // the goals scored meanwhile
      },
      onPause: _services.tilt.stop,
    );
  }

  int _sent = 0;

  /// An observation has reached the server: it may answer a request.
  void _answered() {
    if (_services.outbox.sent == _sent) return;
    _sent = _services.outbox.sent;
    _services.requests.load().catchError((Object _) {});
  }

  void _userChanged() {
    final user = _services.session.user;
    _services.outbox.open(user?.email);
    if (user == null) {
      _services.watchlist.clear();
      _services.requests.clear();
      _services.api.pocket?.clear();
    } else {
      _services.requests.load().catchError((Object _) {}); // the notebook asks again
      _services.watchlist.load().then((_) => _pack()).catchError((Object _) {}); // the page itself will say so
    }
  }

  /// Puts the followed players in the phone, before the stadium and its bad network.
  Future<void> _pack() async {
    final api = _services.api, pocket = api.pocket, user = _services.session.user;
    if (pocket == null) return;
    for (final item in (_services.watchlist.items ?? const <WatchItem>[]).take(20)) {
      if (api.offline.value || _services.session.user != user) return;
      if (pocket.has(ApiClient.keyOf('/players/${item.playerId}'))) continue;
      try {
        await loadPlayer(api, item.playerId);
        await _services.pictures.photo(item.playerId);
      } on ApiError {
        // the next one may answer
      }
    }
  }

  @override
  void dispose() {
    _services.session.removeListener(_userChanged);
    _services.outbox.removeListener(_answered);
    _life.dispose();
    _services.tilt.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.services(
    MaterialApp.router(title: 'ScoutHub', debugShowCheckedModeBanner: false, theme: buildTheme(), routerConfig: _router),
  );
}
