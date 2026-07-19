// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title TrustFrameworkRegistry
/// @notice The governance root of the whole system: an M-of-N multisig of
///         owners controls an allowlist of accredited attester addresses.
///         Every other contract in this project (StatusListAnchor, and the
///         off-chain verifier) treats "is this address in this allowlist"
///         as the definition of "is this attester trustworthy." Kept
///         deliberately small - this is the piece that, if compromised,
///         compromises everything downstream, so it should be easy to
///         read in full and easy to audit.
/// @dev Not a general-purpose multisig (no arbitrary call execution) -
///      deliberately scoped to exactly the two actions this registry needs
///      to support, which is what keeps it auditable at a glance instead
///      of being "yet another Gnosis Safe clone."
contract TrustFrameworkRegistry {
    address[] public owners;
    mapping(address => bool) public isOwner;
    uint256 public required;

    mapping(address => bool) public isAccreditedAttester;

    enum ActionType {
        Add,
        Remove
    }

    struct Proposal {
        ActionType action;
        address attester;
        uint256 confirmations;
        bool executed;
    }

    mapping(uint256 => Proposal) public proposals;
    mapping(uint256 => mapping(address => bool)) public hasConfirmed;
    uint256 public nextProposalId;

    event OwnersSet(address[] owners, uint256 required);
    event ProposalCreated(uint256 indexed id, ActionType action, address indexed attester, address indexed proposer);
    event ProposalConfirmed(uint256 indexed id, address indexed owner, uint256 confirmations);
    event AttesterAdded(address indexed attester);
    event AttesterRemoved(address indexed attester);

    error NotOwner();
    error AlreadyConfirmed();
    error AlreadyExecuted();
    error InvalidRequired();
    error ProposalDoesNotExist();

    modifier onlyOwner() {
        if (!isOwner[msg.sender]) revert NotOwner();
        _;
    }

    constructor(address[] memory _owners, uint256 _required) {
        if (_required == 0 || _required > _owners.length) revert InvalidRequired();
        for (uint256 i = 0; i < _owners.length; i++) {
            isOwner[_owners[i]] = true;
        }
        owners = _owners;
        required = _required;
        emit OwnersSet(_owners, _required);
    }

    /// @notice Propose adding an attester. Auto-confirms as the proposer's
    ///         first confirmation, so a single owner in a 1-of-N setup (or
    ///         the final confirmer in an M-of-N) can execute in one call.
    function proposeAddAttester(address attester) external onlyOwner returns (uint256 id) {
        id = _propose(ActionType.Add, attester);
    }

    function proposeRemoveAttester(address attester) external onlyOwner returns (uint256 id) {
        id = _propose(ActionType.Remove, attester);
    }

    /// @notice Add a confirmation to an existing proposal; executes
    ///         automatically once `required` confirmations are reached.
    function confirm(uint256 id) external onlyOwner {
        if (id >= nextProposalId) revert ProposalDoesNotExist();
        _confirm(id);
    }

    function getOwners() external view returns (address[] memory) {
        return owners;
    }

    function _propose(ActionType action, address attester) internal returns (uint256 id) {
        id = nextProposalId++;
        proposals[id] = Proposal({action: action, attester: attester, confirmations: 0, executed: false});
        emit ProposalCreated(id, action, attester, msg.sender);
        _confirm(id);
    }

    function _confirm(uint256 id) internal {
        Proposal storage p = proposals[id];
        if (p.executed) revert AlreadyExecuted();
        if (hasConfirmed[id][msg.sender]) revert AlreadyConfirmed();

        hasConfirmed[id][msg.sender] = true;
        p.confirmations += 1;
        emit ProposalConfirmed(id, msg.sender, p.confirmations);

        if (p.confirmations >= required) {
            _execute(id);
        }
    }

    function _execute(uint256 id) internal {
        Proposal storage p = proposals[id];
        p.executed = true;

        if (p.action == ActionType.Add) {
            isAccreditedAttester[p.attester] = true;
            emit AttesterAdded(p.attester);
        } else {
            isAccreditedAttester[p.attester] = false;
            emit AttesterRemoved(p.attester);
        }
    }
}
