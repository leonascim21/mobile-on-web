import Foundation

public var GKGameModelMaxScore: Int { 1 << 24 }
public var GKGameModelMinScore: Int { -(1 << 24) }

public protocol GKGameModelUpdate: NSObjectProtocol {
    var value: Int { get set }
}

public protocol GKGameModelPlayer: NSObjectProtocol {
    var playerId: Int { get }
}

public protocol GKGameModel: NSCopying {
    var players: [any GKGameModelPlayer]? { get }
    var activePlayer: (any GKGameModelPlayer)? { get }
    func setGameModel(_ gameModel: any GKGameModel)
    func gameModelUpdates(for player: any GKGameModelPlayer) -> [any GKGameModelUpdate]?
    func apply(_ gameModelUpdate: any GKGameModelUpdate)
    func score(for player: any GKGameModelPlayer) -> Int
    func isWin(for player: any GKGameModelPlayer) -> Bool
    func isLoss(for player: any GKGameModelPlayer) -> Bool
    func unapplyGameModelUpdate(_ gameModelUpdate: any GKGameModelUpdate)
}

extension GKGameModel {
    public func score(for player: any GKGameModelPlayer) -> Int { 0 }
    public func isWin(for player: any GKGameModelPlayer) -> Bool { false }
    public func isLoss(for player: any GKGameModelPlayer) -> Bool { false }
    public func unapplyGameModelUpdate(_ gameModelUpdate: any GKGameModelUpdate) {}

    fileprivate func another() -> (any GKGameModel)? {
        guard let copy = copy(with: nil) as? any GKGameModel else { return nil }
        copy.setGameModel(self)
        return copy
    }
}

public protocol GKStrategist: NSObjectProtocol {
    var gameModel: (any GKGameModel)? { get set }
    var randomSource: (any GKRandom)? { get set }
    func bestMoveForActivePlayer() -> (any GKGameModelUpdate)?
}

/// Tries every move, and every answer to it, as deep as it may look.
open class GKMinmaxStrategist: NSObject, GKStrategist {
    open var gameModel: (any GKGameModel)?
    open var randomSource: (any GKRandom)?
    open var maxLookAheadDepth = 0
    // One model for each step ahead, used over and over.
    private var models: [any GKGameModel] = []

    public override init() { super.init() }

    open func bestMoveForActivePlayer() -> (any GKGameModelUpdate)? { gameModel?.activePlayer.flatMap { bestMove(for: $0) } }

    open func bestMove(for player: any GKGameModelPlayer) -> (any GKGameModelUpdate)? {
        let moves = rated(for: player, onlyBest: true)
        guard let most = moves.map(\.value).max() else { return nil }
        let best = moves.filter { $0.value == most }
        return best[randomSource?.nextInt(upperBound: best.count) ?? 0]
    }

    open func randomMove(for player: any GKGameModelPlayer, fromNumberOfBestMoves numMovesToConsider: Int) -> (any GKGameModelUpdate)? {
        let moves = rated(for: player, onlyBest: false).enumerated().sorted { ($0.element.value, $1.offset) > ($1.element.value, $0.offset) }.map(\.element)
        guard !moves.isEmpty else { return nil }
        return moves[(randomSource ?? GKRandomSource.sharedRandom()).nextInt(upperBound: min(moves.count, max(1, numMovesToConsider)))]
    }

    private func rated(for player: any GKGameModelPlayer, onlyBest: Bool) -> [any GKGameModelUpdate] {
        guard let gameModel, let moves = gameModel.gameModelUpdates(for: player), !moves.isEmpty else { return [] }
        let depth = max(1, maxLookAheadDepth)
        models = (0..<depth).compactMap { _ in gameModel.another() }
        defer { models = [] }
        guard models.count == depth else { return [] }
        var best = Int.min + 1
        for move in moves {
            models[0].setGameModel(gameModel)
            models[0].apply(move)
            // Moves as good as the best one must be recognized, so the limit is just below it.
            move.value = value(1, player, onlyBest ? max(Int.min + 1, best - 1) : Int.min + 1, Int.max)
            best = max(best, move.value)
        }
        return moves
    }

    private func value(_ depth: Int, _ player: any GKGameModelPlayer, _ low: Int, _ high: Int) -> Int {
        let model = models[depth - 1]
        // A win soon is better than one later.
        if model.isWin(for: player) { return GKGameModelMaxScore - depth }
        if model.isLoss(for: player) { return GKGameModelMinScore + depth }
        guard depth < models.count, let active = model.activePlayer, let moves = model.gameModelUpdates(for: active), !moves.isEmpty else { return model.score(for: player) }
        let isMine = active.playerId == player.playerId
        var (low, high) = (low, high), best = isMine ? Int.min + 1 : Int.max
        for move in moves {
            models[depth].setGameModel(model)
            models[depth].apply(move)
            let value = value(depth + 1, player, low, high)
            if isMine {
                best = max(best, value)
                low = max(low, best)
            } else {
                best = min(best, value)
                high = min(high, best)
            }
            if low >= high { break }
        }
        return best
    }
}

/// Plays games to their end by chance, and more of them after the moves that went well.
open class GKMonteCarloStrategist: NSObject, GKStrategist {
    open var gameModel: (any GKGameModel)?
    open var randomSource: (any GKRandom)?
    open var budget = 15
    open var explorationParameter = 4

    public override init() { super.init() }

    private final class Turn {
        let move: (any GKGameModelUpdate)?, player: Int?
        var untried: [any GKGameModelUpdate]?, next: [Turn] = [], games = 0.0, won = 0.0
        init(_ move: (any GKGameModelUpdate)?, by player: Int?) { (self.move, self.player) = (move, player) }
    }

    open func bestMoveForActivePlayer() -> (any GKGameModelUpdate)? {
        guard let gameModel, gameModel.activePlayer != nil, let model = gameModel.another() else { return nil }
        let random = randomSource ?? GKRandomSource.sharedRandom(), root = Turn(nil, by: nil)
        for _ in 0..<max(1, budget) {
            model.setGameModel(gameModel)
            var turn = root, line = [root], winner = result(model)
            while winner == nil, let active = model.activePlayer {
                if turn.untried == nil { turn.untried = model.gameModelUpdates(for: active) ?? [] }
                if let count = turn.untried?.count, count > 0 {
                    let new = Turn(turn.untried!.remove(at: random.nextInt(upperBound: count)), by: active.playerId)
                    turn.next.append(new)
                    model.apply(new.move!)
                    line.append(new)
                    break
                }
                let games = log(turn.games + 1)
                func worth(_ turn: Turn) -> Double { turn.won / turn.games + (Double(max(0, explorationParameter)) * games / turn.games).squareRoot() * 0.5 }
                guard let next = turn.next.max(by: { worth($0) < worth($1) }) else { break }
                model.apply(next.move!)
                line.append(next)
                turn = next
                winner = result(model)
            }
            winner = winner ?? result(model)
            for _ in 0..<1000 {
                guard winner == nil, let active = model.activePlayer, let moves = model.gameModelUpdates(for: active), !moves.isEmpty else { break }
                model.apply(moves[random.nextInt(upperBound: moves.count)])
                winner = result(model)
            }
            for turn in line {
                turn.games += 1
                // Nobody won: half a win for all.
                turn.won += winner.map { $0 == turn.player ? 1 : 0 } ?? 0.5
            }
        }
        let best = root.next.max { ($0.games, $0.won) < ($1.games, $1.won) }
        best?.move?.value = Int((best!.won / best!.games * 100).rounded())
        return best?.move
    }

    /// The player who won, if the game is over.
    private func result(_ model: any GKGameModel) -> Int? {
        let players = model.players ?? []
        if let winner = players.first(where: { model.isWin(for: $0) }) { return winner.playerId }
        guard let loser = players.first(where: { model.isLoss(for: $0) }) else { return nil }
        return players.first { $0.playerId != loser.playerId }?.playerId ?? .min
    }
}
