async function saveUsername(id, username) {
    if ([...username].length > 50) {
        throw new Error("Username cannot exceed 50 characters.");
    }

    const db = await ready();

    const { data, error } = await db
        .from("profiles")
        .upsert(
            { user_id: id, username },
            { onConflict: "user_id" }
        )
        .select()
        .single();

    if (error) throw new Error(error.message);

    try {
        localStorage.setItem("forumUsername", username);
    } catch {}

    return data;
}
