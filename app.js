// ------------------------------------
// CONFIGURATION
// ------------------------------------
let web3;
let account;

const PINATA_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJmNzExMTlmMy0wMWRmLTQwNjAtOGI1Zi03ODdlYWRiM2JkOTQiLCJlbWFpbCI6InByYWRodW1ua29zaHRhQGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJwaW5fcG9saWN5Ijp7InJlZ2lvbnMiOlt7ImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxLCJpZCI6IkZSQTEifSx7ImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxLCJpZCI6Ik5ZQzEifV0sInZlcnNpb24iOjF9LCJtZmFfZW5hYmxlZCI6ZmFsc2UsInN0YXR1cyI6IkFDVElWRSJ9LCJhdXRoZW50aWNhdGlvblR5cGUiOiJzY29wZWRLZXkiLCJzY29wZWRLZXlLZXkiOiIxODE2NmFiYTM2Njg1YTMwZDVlYyIsInNjb3BlZEtleVNlY3JldCI6ImNkYmQxN2QzMDZiZGRjN2JiOWUwZTAyMDljODBkOWU0NTAzODU5ZTNhMGZmYjNhZmVlM2FjN2FlOWE2NTRlNWUiLCJleHAiOjE3OTU0NzgwMzl9.4sM02yhDNJtga9YAfVEiJZAd8e0yqBBJVGd1lr5r3Ss";


// ------------------------------------
// LANDING PAGE
// ------------------------------------
function enterSite() {
    document.getElementById("landing").style.display = "none";
    document.getElementById("app").classList.remove("hidden");
}

// Helpers
function scrollToCreate() {
    document.getElementById("createSection").scrollIntoView({ behavior: "smooth" });
}
function scrollToAuctions() {
    document.getElementById("auctionSection").scrollIntoView({ behavior: "smooth" });
}

function fmt(ts) {
    return new Date(Number(ts) * 1000).toLocaleString();
}


// ------------------------------------
// CONNECT WALLET
// ------------------------------------
async function connectWallet() {
    if (!window.ethereum) return alert("Install MetaMask first!");

    const accounts = await ethereum.request({ method: "eth_requestAccounts" });
    account = accounts[0];
    web3 = new Web3(window.ethereum);

    document.getElementById("connectBtn").innerText =
        "Connected: " + account.slice(0, 6) + "..." + account.slice(-4);

    // Show owner panel if wallet = contract owner
    const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);
    const owner = await c.methods.owner().call();
    if (owner.toLowerCase() === account.toLowerCase()) {
        document.getElementById("ownerPanel").style.display = "block";
    }
}


// ------------------------------------
// PINATA UPLOAD
// ------------------------------------
async function uploadToPinata(file) {
    const url = "https://api.pinata.cloud/pinning/pinFileToIPFS";
    const data = new FormData();
    data.append("file", file);
    data.append("pinataMetadata", JSON.stringify({ name: file.name }));

    const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${PINATA_JWT}` },
        body: data
    });

    if (!res.ok) {
        const txt = await res.text();
        throw new Error("Pinata upload failed:\n" + txt);
    }

    const j = await res.json();
    return j.IpfsHash;
}


// ------------------------------------
// CREATE AUCTION
// ------------------------------------
async function uploadAndCreate() {
    try {
        if (!web3 || !account) await connectWallet();

        const file = document.getElementById("fileInput").files[0];
        if (!file) return alert("Upload an artwork image first!");

        const cid = await uploadToPinata(file);

        const title = document.getElementById("title").value;
        const desc = document.getElementById("desc").value;

        const start = new Date(document.getElementById("start").value).getTime() / 1000;
        const end = new Date(document.getElementById("end").value).getTime() / 1000;

        const reserveETH = document.getElementById("reserve").value;
        const reserveWei = web3.utils.toWei(reserveETH, "ether");

        const bondETH = document.getElementById("bond").value;
        const bondWei = web3.utils.toWei(bondETH, "ether");

        const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);

        await c.methods.createAuction(
            cid,
            title,
            desc,
            start,
            end,
            reserveWei,
            bondWei
        ).send({ from: account });

        alert("Auction Created!");
        loadAuctions();

    } catch (err) {
        console.error(err);
        alert(err.message || err);
    }
}


// ------------------------------------
// LOAD AUCTIONS
// ------------------------------------
async function loadAuctions() {
    if (!web3) web3 = new Web3(window.ethereum || "https://rpc.sepolia.org");

    const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);
    const count = await c.methods.auctionCount().call();

    const list = document.getElementById("auctionList");
    list.innerHTML = "";

    for (let i = 1; i <= count; i++) {
        const a = await c.methods.getAuction(i).call();

        if (!a.exists) continue;

        const imgUrl = a.artworkCID
            ? `https://gateway.pinata.cloud/ipfs/${a.artworkCID}`
            : "logo.png";

        const card = document.createElement("div");
        card.className = "auction-card";

        card.innerHTML = `
            <img src="${imgUrl}" class="art">

            <div class="card-body">
                <h3>${a.title}</h3>
                <p>${a.description}</p>
                <p><b>Seller:</b> ${a.seller}</p>
                <p><b>Start:</b> ${fmt(a.startTime)}</p>
                <p><b>End:</b> ${fmt(a.endTime)}</p>
                <p><b>Highest Bid:</b> ${web3.utils.fromWei(a.highestBid, "ether")} ETH</p>
                <p><b>Bond Required:</b> ${web3.utils.fromWei(a.bondRequired, "ether")} ETH</p>
                <p><b>Ended:</b> ${a.ended ? "Yes" : "No"}</p>

                <br>
                <button class="btn" onclick="depositBond(${i}, ${a.bondRequired})">Deposit Bond</button>

                <input id="bid_${i}" placeholder="Bid (ETH)" class="input">

                <button class="btn primary" onclick="placeBid(${i})">Place Bid</button>

                <button class="btn" onclick="endAuction(${i})">End Auction</button>
            </div>
        `;

        list.appendChild(card);
    }
}


// ------------------------------------
// BOND
// ------------------------------------
async function depositBond(id, bondRequired) {
    try {
        if (!web3 || !account) await connectWallet();

        const wei = String(bondRequired);

        const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);

        await c.methods.depositBond(id).send({
            from: account,
            value: wei
        });

        alert("Bond deposited!");
    } catch (err) {
        alert(err.message || err);
    }
}


// ------------------------------------
// BIDDING
// ------------------------------------
async function placeBid(id) {
    try {
        if (!web3 || !account) await connectWallet();

        const val = document.getElementById(`bid_${id}`).value;
        if (!val) return alert("Enter bid amount");

        const wei = web3.utils.toWei(val, "ether");
        const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);

        await c.methods.bid(id).send({
            from: account,
            value: wei
        });

        alert("Bid placed!");
        loadAuctions();

    } catch (err) {
        alert(err.message || err);
    }
}


// ------------------------------------
// END AUCTION
// ------------------------------------
async function endAuction(id) {
    try {
        if (!web3 || !account) await connectWallet();

        const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);
        await c.methods.endAuction(id).send({ from: account });

        alert("Auction ended!");
        loadAuctions();
    } catch (err) {
        alert(err.message || err);
    }
}


// ------------------------------------
// WITHDRAW REFUNDS
// ------------------------------------
async function withdrawRefund() {
    try {
        if (!web3 || !account) await connectWallet();

        const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);

        await c.methods.withdraw().send({ from: account });

        alert("Refund withdrawn!");

    } catch (err) {
        alert(err.message || err);
    }
}


// ------------------------------------
// OWNER: CHANGE DEFAULT BOND
// ------------------------------------
async function updateDefaultBond() {
    try {
        if (!web3 || !account) await connectWallet();

        const val = document.getElementById("newBond").value;
        if (!val) return alert("Enter new bond in wei");

        const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);

        await c.methods.setParticipationBondDefault(val).send({
            from: account
        });

        alert("Default bond updated!");

    } catch (err) {
        alert(err.message || err);
    }
}


// ------------------------------------
// INIT
// ------------------------------------
window.addEventListener("load", async () => {
    // Auto-load auction listing
    loadAuctions();

    // Pre-fill time inputs
    const start = new Date();
    const end = new Date(start.getTime() + 3600 * 1000);

    document.getElementById("start").value =
        start.toISOString().slice(0, 16);
    document.getElementById("end").value =
        end.toISOString().slice(0, 16);
});
