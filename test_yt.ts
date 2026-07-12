import youtubedl from "youtube-dl-exec";

async function run() {
    // Simulate what the fixed code does
    let url = "https://www.youtube.com/@Mehra_Gaming1";
    if (url.includes("youtube.com/@") && !url.includes("/videos")) {
        url = url.replace(/\/?$/, "/videos");
    }
    console.log("Normalized URL:", url);

    const raw = await youtubedl(url, {
        dumpSingleJson: true,
        flatPlaylist: true,
        playlistEnd: 3,
    });

    const items = (raw as any).entries || [];
    const videos = items.filter((i: any) => i && i.title).map((i: any) => ({
        title: i.title,
        url: i.url || i.webpage_url || "",
    }));

    console.log(`Found ${videos.length} videos:`);
    videos.forEach((v: any, idx: number) => console.log(`  ${idx + 1}. ${v.title}`));
}

run();
